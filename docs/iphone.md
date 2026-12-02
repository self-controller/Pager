# Reading on your iPhone

Pager runs on this computer. The Pager app on your iPhone reaches it over
[iroh](https://www.iroh.computer): this computer has an ID (an iroh endpoint, a public key), and the
phone dials that ID. It connects directly when it can and through a relay when it can't. No socket
listens for phones, and there is no address or account to set up. Remote access is off until you
turn it on, and it answers only phones you paired and allowed on this computer.

In short: install the app (step 3), turn on remote access (step 2), scan the QR code, and choose
**Allow**.

```
iPhone, Pager app ──iroh, direct or through a relay──▶ iroh endpoint, inside Pager ──▶ Pager's remote app
                                                       dialed by this computer's ID    (paired phones only)
```

Run every `sudo`, `systemctl` and `loginctl` command below yourself. Pager never runs them.

## 1. Keep Pager running

The phone reads from this computer, so Pager must be running and the computer awake. The one
exception is the Pager app's downloaded books: choose **Download** on a book and the phone reads it,
and keeps your place and highlights, with the computer asleep or out of reach
([ios/README.md, "The copy"](../ios/README.md#the-copy-reading-when-your-computer-cant-be-reached)).
A server started by the `pager` command stops itself after six idle hours, so run it as a user
service instead.

Build the web app once (and again after you update Pager):

```sh
cd ~/Desktop/projects/Pager && VITE_USE_HTTP=1 npm run build
cargo build --release --manifest-path server/Cargo.toml
```

Create `~/.config/systemd/user/pager.service`:

```ini
[Unit]
Description=Pager, the reading service (and the phones' remote access when it is on)

[Service]
WorkingDirectory=%h/Desktop/projects/Pager
ExecStart=%h/Desktop/projects/Pager/server/target/release/pager-server
# Where your books and Pager's data live. Use the folders you already read from:
# npm run dev:server uses server/.data-dev; the pager command uses ~/.local/share/pager.
Environment=PAGER_READS_DIR=%h/Desktop/projects/Pager/reads
Environment=PAGER_DATA_DIR=%h/Desktop/projects/Pager/server/.data-dev
# PAGER_BACKGROUND stays unset: this server never shuts itself down when idle.
Restart=on-failure

[Install]
WantedBy=default.target
```

Then:

```sh
pager --stop                                # if the pager command started one already (it holds port 3006)
systemctl --user daemon-reload
systemctl --user enable --now pager
systemctl --user status pager               # "active (running)"
loginctl enable-linger $USER                # keep user services running when you're logged out
```

The `pager` command finds this server on port 3006 and uses it. **The computer must not sleep:**
in Settings → Power, turn Automatic Suspend off (at least while plugged in).

## 2. Turn on remote access

Open Pager on the computer (`http://localhost:3006`), then **Settings → Phone**:

1. Switch **Remote access** on. At once, without a restart, Pager starts its iroh endpoint. The first
   time, Pager makes this computer's key (step 4.1). Switching it off closes every phone's connections.
2. **This computer's ID** appears within a few seconds, with the relay that carries it, or "no relay
   reached yet" until one is reached.
3. **Pair a phone** shows a QR code and a code like `BCDF-GHJK` for five minutes. It stays greyed out
   until remote access is on and iroh has started ("Starting remote access…").

## 3. The Pager app

The app's source is in `ios/`. [ios/README.md](../ios/README.md) has the one-time tools (Swift,
xtool, an Xcode download for its iOS SDK), the build, and the install over USB. Once it's installed:

1. On the computer, turn on remote access and choose **Pair a phone** (step 2).
2. Scan the QR code with the Camera. It opens a `pager://pair` link in the app, which dials this
   computer and fills in the code.
3. Choose **Pair** on the phone, then **Allow** on the computer.

The app keeps its token in the Keychain; tap three times with two fingers for its diagnostics.

## 4. How the phone reaches this computer

### 4.1 This computer's ID

- The iroh endpoint's ID is this computer's ID, an Ed25519 public key. Its secret key is
  `remote/endpoint.key` in Pager's data folder (mode 0600; with the service above,
  `server/.data-dev/remote/endpoint.key`).
- **Settings → Phone** shows the start of the ID; hold the pointer over it for the whole ID.
  `curl -s http://localhost:3006/api/health` shows it too, as `remote.endpointId`, and
  `journalctl --user -u pager` has "Phones can reach this computer over iroh" with the ID each time
  the endpoint starts.
- Deleting the key gives the computer a new ID, and every phone paired over iroh must pair again.
  Turn remote access off first; Pager makes a new key when you turn it back on.
- There is no port to open or forward. The endpoint connects out to its relay. A phone connects
  directly when the networks allow it (the same Wi-Fi, for example) and through the relay when they
  don't. The relay passes encrypted packets and can't read them.

### 4.2 The relay

Until you run your own relay, Pager uses n0's public relays and discovery (n0 makes iroh). While
remote access is on, those are the only outside hosts Pager connects to; when it is off, Pager
makes no outside connections for phones.

Your own relay comes before anyone else uses Pager. [docs/relay.md](relay.md) sets one up on a small
VPS, with a token so only your computer and your phones can use it. Then enter its address and token
in **Settings → Phone → Your own relay**. With your own relay, Pager connects to it alone, with no n0
discovery. Changing it restarts the endpoint. The pairing link carries the relay and its token, so
pair phones again after a change.

### 4.3 Try it with the fake phone

The fake phone, `server/examples/fake-phone.rs`, does what the app does: it dials this
computer's ID, pairs, and reads. Run it on this computer, or on another computer with this repository
and Rust to test from another network (a phone's hotspot, for example).

1. On the computer, choose **Settings → Phone → Pair a phone** and leave the dialog open (closing it
   cancels the code). Under the QR code, the dialog shows the link the QR code carries,
   `pager://pair?v=1&t=endpoint...&code=XXXX-XXXX`. Copy it.
2. Run the fake phone with that link. Keep the quotes: the link contains `&`.

   ```sh
   cd ~/Desktop/projects/Pager/server
   cargo run --release --example fake-phone -- 'pager://pair?v=1&t=...&code=XXXX-XXXX' --key ~/fake-phone.key
   cargo run --release --example fake-phone -- 'pager://pair?...' --key ~/fake-phone.key --relay-only   # only through the relay
   ```

   `--key` keeps the fake phone's own key in that file (made on the first run), so it stays the same
   phone from run to run. `--name "Some name"` names it (default `Fake phone`). The first run compiles
   it.
3. It prints the computer's ID, its own ID, `Connected.`, and `Asked to pair. Choose Allow on the
   computer...`. On the computer, the dialog asks **Allow "Fake phone" to read your library?** and
   shows where it asked from (an address and port, or `relay`). Choose **Allow**.
4. The fake phone prints `Paired as "Fake phone"`, the number of documents and some titles, its
   health, and the events of the live stream for five seconds. Then it stops.
5. **Settings → Phone** lists **Fake phone**, last seen from an address and port, or `from relay`
   after `--relay-only`. **Revoke** it, then **Remove** it.

To read again later without pairing, give it the ticket (the `t=` part of the link), the token it
printed, and the same key file:

```sh
cargo run --release --example fake-phone -- --ticket 'endpoint...' --token '<token>' --key ~/fake-phone.key
```

Without `--key`, each run is a new phone with a new ID: the token it printed is no use on the next
run, and Pager closes the connection as `not paired`.

## 5. Paired phones

From the phone you can read, highlight, write notes and save your place. Adding, renaming, moving and
deleting files stays on the computer.

**Settings → Phone** on the computer lists paired phones, with when and from where each was last
seen. Click a name to rename it. **Revoke** a phone and it is refused from its very next request,
and disconnected at once. **Remove** takes a revoked or expired phone off the list.

- A phone's token works only from that phone (its own iroh key).
- A phone that pairs again replaces its old entry, which then shows as Revoked.
- A phone unused for 90 days expires.

## 6. When it doesn't work

| What you see | Why | What to do |
|---|---|---|
| The app opens on "Pair this phone" | The phone was revoked, or its credential is gone (for example, the app was deleted) | Pair again (step 3). Remove the old entry on the computer. |
| The pairing page after a long time away | A phone unused for 90 days expires | Pair again; the old entry shows as Expired. Remove it. |
| Changes made on the computer stop showing up live | The live stream closed (the phone was revoked, or remote access was switched off) | Reopen the app; if it asks to pair, pair again. |
| The app can't reach the computer | Pager isn't running, the computer is asleep, or remote access is off | `systemctl --user status pager` and `journalctl --user -u pager -n 50`. Check Settings → Phone → Remote access is on. |
| Pairing says the code doesn't match | A typo; five wrong codes close the window | Check the code; choose New code on the computer if it closed. |
| **Pair a phone** is greyed out | Remote access is off, or iroh hasn't started ("Starting remote access…" that stays means it failed) | Step 2. `journalctl --user -u pager -n 50` says why iroh couldn't start. |
| Settings → Phone says "no relay reached yet" and stays that way | The computer can't reach n0's relays (offline, or a network that blocks them) | Check the computer's internet connection. A phone on the same network may still connect directly. |
| The fake phone stops with "couldn't reach the computer" | Remote access is off, Pager isn't running, or (with `--relay-only`) the relay can't be reached | Check Settings → Phone: remote access on, a relay reached. |
| The fake phone's connection is closed as `not paired` | No pairing window is open (the dialog was closed, or the code expired), and this phone isn't paired, or it ran without the `--key` it paired with | Run it with the same `--key`, or open **Pair a phone**, copy the fresh link (step 4.3), and run it again. |

Reading with the computer out of reach is built into the Pager app: books you choose **Download**
for are kept on the phone, and places and highlights made meanwhile are sent when the computer is
reached ([ios/README.md, "The copy"](../ios/README.md#the-copy-reading-when-your-computer-cant-be-reached)).
Not built: downloads while the app is closed, and a computer that is always on (a small server that
holds the library, so the phone reaches it whenever it has signal). Your own relay is ready to deploy
([docs/relay.md](relay.md)). The protocol the app speaks, `pager/1`, and its tokens bound to the
phone's endpoint are in [API.md, "Phones over iroh"](../API.md#phones-over-iroh).
