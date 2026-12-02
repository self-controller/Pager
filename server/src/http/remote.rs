//! The remote app: what a paired phone reaches over iroh. The bridge (`remote::bridge`) calls it in
//! this process with a `Peer` extension naming the phone's endpoint, which no header can forge; a
//! request without one is refused. Every /api request needs a paired, unrevoked, unexpired device,
//! except health and pairing. The only credential is a bearer token, good only from the endpoint it
//! was paired from. Routes are denied by default; REMOTE_ALLOW opens the reading surface of the
//! shared router. The phone app carries its own copy of the web app, so nothing else is served.

use super::{api, created, json_object, ok, DeviceCtx, Peer};
use crate::app::App;
use crate::config::{API_VERSION, VERSION};
use crate::errors::AppError;
use crate::model::{Health, HealthRemote, PairPollResult, RemoteDevice};
use crate::Result;
use axum::body::Bytes;
use axum::extract::{Extension, Request, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::Router;
use regex::Regex;
use std::sync::{Arc, OnceLock};

/// Everything a paired device may call, as the shared router registers it (paths inside /api).
/// Anything else is refused with 403 before its handler runs. A test checks every registered route
/// is either here or in REMOTE_DENY / REMOTE_REPLACED, so a new route can't slip through.
pub const REMOTE_ALLOW: &[&str] = &[
    // Reading
    "GET /documents",
    "GET /documents/:id",
    "GET /documents/:id/sections/:sid",
    "GET /documents/:id/locate",
    "PATCH /documents/:id",
    "PUT /documents/:id/progress",
    "GET /documents/:id/history",
    "GET /documents/:id/sessions",
    // Highlights and notes
    "GET /documents/:id/annotations",
    "POST /documents/:id/annotations",
    "GET /annotations/:aid",
    "PATCH /annotations/:aid",
    "DELETE /annotations/:aid",
    "POST /annotations/:aid/restore",
    "GET /annotations",
    "GET /highlights",
    "GET /tags",
    // Tool records: opaque data, no effect on files
    "GET /tools/:tool/records",
    "POST /tools/:tool/records",
    "GET /tools/:tool/records/:rid",
    "PATCH /tools/:tool/records/:rid",
    "DELETE /tools/:tool/records/:rid",
    "GET /search",
    "GET /search/documents",
    // Reading settings (the UI's own JSON)
    "GET /settings",
    "PATCH /settings/global",
    "PATCH /settings/documents/:id",
    "DELETE /settings/documents/:id",
    "GET /presets",
    "POST /events",
    "GET /stream",
    "GET /assets/:file",
    "GET /tree",
    "GET /sync/manifest",
    // Context briefings: reading them is free; a new run from a phone spends the computer's API key,
    // so each phone gets `context.phoneDailyLimit` of them in a rolling 24 hours (429 limit_reached).
    "GET /tools/context/status",
    "GET /tools/context/briefings",
    "GET /tools/context/briefings/:id",
    "POST /tools/context/briefings/:id",
    "GET /tools/context/runs/:rid",
    // Pictures and Wikipedia intros for the map (Phase 5): free lookups, cached on the computer.
    "GET /tools/context/media",
];

/// Refused from a phone. Listed so the route test can tell a deliberate refusal from a forgotten route.
pub const REMOTE_DENY: &[&str] = &[
    "PATCH /settings/app",
    "POST /presets",
    "PATCH /presets/:pid",
    "DELETE /presets/:pid",
    "GET /events",
    "DELETE /events",
    "GET /sources",
    "POST /sources",
    "DELETE /sources/:id",
    "POST /uploads",
    "POST /files",
    "POST /folders",
    "POST /files/move",
    "DELETE /files",
    "POST /files/import",
    "POST /files/reveal",
    "GET /jobs/:id",
    "DELETE /documents/:id",
    "POST /documents/:id/reload",
    "POST /documents/:id/merge",
    "GET /export",
    "POST /import",
    "GET /documents/:id/export",
    "POST /mirror/rebuild",
    "POST /shutdown",
];

/// Answered by the remote app itself, ahead of the shared router.
pub const REMOTE_REPLACED: &[&str] = &["GET /health"];

fn allowed() -> &'static Vec<(String, Regex)> {
    static ALLOWED: OnceLock<Vec<(String, Regex)>> = OnceLock::new();
    ALLOWED.get_or_init(|| {
        static PARAM: OnceLock<Regex> = OnceLock::new();
        let param = PARAM.get_or_init(|| Regex::new(r":[A-Za-z]+").unwrap());
        REMOTE_ALLOW
            .iter()
            .map(|r| {
                let (method, pattern) = r.split_once(' ').unwrap();
                // `:param` matches one path segment.
                (method.to_string(), Regex::new(&format!("^{}$", param.replace_all(pattern, "[^/]+"))).unwrap())
            })
            .collect()
    })
}

/// `api_path` is inside /api. HEAD is a GET.
pub fn remote_allows(method: &str, api_path: &str) -> bool {
    let m = if method == "HEAD" { "GET" } else { method };
    allowed().iter().any(|(am, re)| am == m && re.is_match(api_path))
}

/// Absolute paths in a message become their last segment, so nothing about this computer's folders leaves it.
pub fn redact_paths(text: &str) -> String {
    static RE: OnceLock<Regex> = OnceLock::new();
    let re = RE.get_or_init(|| Regex::new(r#"(^|[\s'"(=])((?:/[^\s'"()/]+)+/?)"#).unwrap());
    re.replace_all(text, |caps: &regex::Captures| {
        let p = caps[2].trim_end_matches('/');
        format!("{}{}", &caps[1], p.rsplit('/').next().unwrap_or(""))
    })
    .into_owned()
}

fn is_api_path(p: &str) -> bool {
    p == "/api" || p.starts_with("/api/")
}

/// Informational only (shown on the desktop): where the connection came from (`ip:port`, or "relay").
fn client_ip(peer: &Peer) -> Option<String> {
    Some(peer.addr.clone())
}

/// The bearer token a request carries.
fn credential(headers: &HeaderMap) -> Option<String> {
    let auth = headers.get(header::AUTHORIZATION)?.to_str().ok()?;
    let rest = auth.strip_prefix("Bearer ").or_else(|| auth.strip_prefix("bearer "))?;
    let token = rest.trim();
    if token.is_empty() || token.contains(char::is_whitespace) {
        return None;
    }
    Some(token.to_string())
}

fn no_peer() -> AppError {
    AppError::new(403, "forbidden", "Pager answers phones over iroh only.")
}

async fn health(State(app): State<Arc<App>>, headers: HeaderMap, peer: Option<Extension<Peer>>) -> Result<Response> {
    let peer = peer.map(|p| p.0).ok_or_else(no_peer)?;
    let ip = client_ip(&peer);
    let peer_id = peer.endpoint_id.clone();
    let device = match credential(&headers) {
        Some(token) => app.run(move |c| c.device_authenticate(&token, ip.as_deref(), &peer_id)).await.ok().flatten(),
        None => None,
    };
    // Health also names this computer's ID and the relay carrying it, so the phone can refresh its
    // ticket; a paired phone also gets your relay's token, in case it changed.
    let iroh = app.iroh.info();
    let relay_token = if device.is_some() { app.iroh.relay_token() } else { None };
    let remote = if device.is_none() && iroh.is_none() {
        None
    } else {
        Some(HealthRemote { device: device.map(|d| RemoteDevice { id: d.id, name: d.name }), endpoint_id: iroh.as_ref().map(|i| i.endpoint_id.clone()), relay: iroh.and_then(|i| i.relay), relay_token })
    };
    Ok(ok(Health {
        app: "pager".into(),
        api_version: API_VERSION,
        version: VERSION.into(),
        pid: None,
        port: None,
        data_dir: None,
        reads_dir: None,
        started_at: None,
        remote: Some(remote),
    }))
}

async fn pair(State(app): State<Arc<App>>, peer: Option<Extension<Peer>>, body: Bytes) -> Result<Response> {
    let peer = peer.map(|p| p.0).ok_or_else(no_peer)?;
    let b = json_object(&body)?;
    let ip = client_ip(&peer);
    // The phone's endpoint is recorded with the request and written to the device on approval.
    let endpoint_id = peer.endpoint_id;
    let r = app.run(move |c| c.pairing.request(&b, ip.as_deref(), &endpoint_id)).await?;
    Ok(created(r))
}

async fn pair_poll(State(app): State<Arc<App>>, peer: Option<Extension<Peer>>, body: Bytes) -> Result<Response> {
    if peer.is_none() {
        return Err(no_peer());
    }
    let b = json_object(&body)?;
    let r = app.run(move |c| c.pairing.poll(&b)).await?;
    match r {
        PairPollResult::Pending { .. } => Ok((StatusCode::ACCEPTED, axum::Json(r)).into_response()),
        PairPollResult::Done { .. } => Ok(ok(r)),
    }
}

/// Device authentication and the allowlist.
async fn gate(State(app): State<Arc<App>>, req: Request, next: Next) -> Response {
    app.touch();
    let path = req.uri().path().to_string();
    if !is_api_path(&path) {
        return next.run(req).await;
    }
    let method = req.method().as_str().to_string();
    let public = matches!((method.as_str(), path.as_str()), ("GET", "/api/health") | ("HEAD", "/api/health") | ("POST", "/api/pair") | ("POST", "/api/pair/poll"));
    if public {
        return next.run(req).await;
    }
    let Some(peer) = req.extensions().get::<Peer>().cloned() else {
        return no_peer().into_response();
    };
    let ip = client_ip(&peer);
    let device = match credential(req.headers()) {
        Some(token) => app.run(move |c| c.device_authenticate(&token, ip.as_deref(), &peer.endpoint_id)).await.ok().flatten(),
        None => None,
    };
    let Some(device) = device else {
        return AppError::new(401, "unauthorized", "Pair this phone with Pager to read your library.").into_response();
    };
    if !remote_allows(&method, &path[4..]) {
        return AppError::new(403, "forbidden", "That isn't available from a phone.").into_response();
    }
    let mut req = req;
    req.extensions_mut().insert(DeviceCtx(device));
    next.run(req).await
}

async fn redact(res: Response) -> Response {
    super::errors::redact_response(res, redact_paths).await
}

pub fn remote_app(app: &Arc<App>) -> Router {
    let shared = api(app, true).router.route("/health", get(health)).route("/pair", post(pair)).route("/pair/poll", post(pair_poll));
    Router::new()
        .nest("/api", shared)
        .fallback(|| async { (StatusCode::NOT_FOUND, "Not found") })
        .layer(middleware::from_fn_with_state(app.clone(), gate)).layer(middleware::map_response(redact)).layer(middleware::map_response(super::errors::json_413)).with_state(app.clone())
}
