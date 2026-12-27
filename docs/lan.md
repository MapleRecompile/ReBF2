# Local multiplayer

## Download edition (play.bat or play.sh)

Use the same build and Battlefield 2 1.50 assets on both computers. Connect them to the same trusted private IPv4 LAN. Internet access is optional for local games.

1. Start the launcher on each machine and sign in as LocalPlayer.
2. Host selects Multiplayer → Create Local, adds a map to the rotation and starts the server. Try Dalian Plant, Conquest, 64 players. Keep the host running.
3. Visitors open Multiplayer → Join Local. Leave the list open while the host loads. Select the room when it appears and click Join Server. The visitor page restarts and BF2 connects automatically.
4. Click Join Game, select a team and spawn point, then Done. Check both names with Tab. Visitors can use F8 to leave and return to the launcher menu. Closing the host ends the session.

The launcher uses local WebSocket and native UDP. Allow Node.js on private networks. The host needs UDP 47862 free. Only one host can listen per machine. A guest Wi-Fi network, blocked subnet broadcasts or a VPN can prevent discovery. Check these first if the list stays empty. The launcher does not discover original Windows servers. Use only trusted networks, as LAN packets are not encrypted.

## Join Internet in the download edition

Select a compatible server in Multiplayer → Join Internet. The launcher checks the selected address and ports against a fresh bflist.io list before opening native UDP sockets. No Wisp URL is needed. Online accounts, server passwords, custom mods and anti-cheat software are not supplied by the launcher.

Join Server starts a fresh BF2 instance in the same tab with the compiled engine. The first reply indicator confirms only that the game port responded. BF2 still needs to complete the handshake and load the map.

When prompted, choose Skip or enter your own 20-character BF2 serial with or without hyphens. The five visible boxes advance after four characters each. You can paste the full serial into any box. ReBF2 normalizes the serial to uppercase and formats the virtual registry entry using the [BF2 manual repair instructions on EA Forums](https://forums.ea.com/discussions/battlefield-franchise-discussion-en/battlefield-2-invalid-cd-key/6002912). Do not enter a registry prefix. Enter and Continue submit it to the local game Worker. Escape skips it. Use this only in your trusted local download and with a server you trust. Do not share your value or include it in a bug report. The launcher does not save it in the profile, browser storage or server list. The original game handles network verification. With diagnostics enabled, the first successful registry data read is logged without its contents. This confirms local delivery only. Server acceptance still requires a valid license.

For connection diagnostics, run `BF2_JOIN_LOG=1 ./play.sh` or set `BF2_JOIN_LOG=1` in the same Windows command prompt before running `play.bat`. The launcher prints elapsed milliseconds, directory flags, UDP port numbers, packet sizes, OS errors and cumulative sent/received counts per port on socket release. Packet logs are sampled. The diagnostic output excludes packet contents and credentials. A successful send only confirms local submission. Zero replies cannot distinguish network loss from a silent server policy. Ranked and anti-cheat flags describe the directory entry and do not explain a disconnect.

Use Disconnect to leave a match. Press F8 to cancel or return to the list with the same selection. If you leave abruptly the remote server can keep your name in the roster briefly. Wait for it to disappear before rejoining.

## BF2Hub login in the download edition

This mode is optional. Without `--online` the launcher never contacts BF2Hub.

1. Run `play-bf2hub.bat` on Windows or `./play.sh --online` on macOS and Linux. Enter your CD key when asked, or choose Skip.
2. Open Manage Accounts → Retrieve Account and enter your existing BF2Hub account.
3. Open Multiplayer → Join Internet. Clear the Punkbuster filter, click Apply Filters, select a server and click Join Server.

The login address is looked up through `bf2hub.p.bf2.org`, a third-party DNS name. The launcher uses an address only if that server presents a valid bf2hub.com certificate, and otherwise refuses to start the session. Account connections are limited to the login, server list and stats ports. The original account protocol itself is not encrypted and sends the password in clear text when retrieving an account, so use a password you use nowhere else.

Accounts and their settings, such as resolution and controls, are kept in `build/local-options/bf2hub-accounts.json` for the next launch. The password is included only if you tick Remember Password in the game. It is encrypted with `bf2hub-accounts.key` in the same folder, which on Windows only your Windows account can open. On macOS and Linux only file permissions protect that key. Treat both files as private. Delete them, or delete the account in the game, to forget it. PunkBuster servers are not supported. This is not an official BF2Hub client.

## Website edition

Open [ReBF2](https://retrogaming.dpdns.org/ReBF2.html) on both computers. Use a trusted network. Anyone sharing the same public IPv4 address or IPv6 /64 may see your room. Direct connections may reveal network addresses. VPNs, guest Wi-Fi, VLANs and different network exits can prevent discovery or pairing.

1. Choose Multiplayer → Create Local, add a map and start the server. The listing appears automatically after both game ports bind and the status query succeeds.
2. On the second computer open Multiplayer → Join Local. Leave the list open while the host loads. Select a ready room and click Join Server. The page reloads once to start the guest with a separate seat profile.
3. The visitor queries the server on UDP 29900 over WebRTC and starts BF2 with the virtual game address 10.86.0.1:16567. Connected seats include the host and can differ from the in-game scoreboard. Use Tab to check the roster. Press F8 to leave as a visitor.

Cloudflare handles discovery and signaling. Existing game channels continue during a directory outage. The host republishes occupied seats on recovery. The first connection uses local candidates only. On a failed direct connection, one retry uses [Cloudflare STUN](https://developers.cloudflare.com/realtime/turn/) on UDP 3478 to gather additional addresses. Cloudflare sees the public source address. Game traffic still travels directly to the host. There is no TURN relay. A server query timeout after WebRTC opens is reported separately. The download edition has a separate directory.

## Two-computer acceptance check

Use the same edition on both computers. Disable VPN or TUN for the baseline. For the download edition disconnect the WAN while keeping the router and private LAN running. For the website keep Internet access on. Open Join Local before starting the host and wait for the room without refreshing.

Choose Dalian Plant, 64-player Conquest. Both players should join a team, spawn and check the roster with Tab. Take turns walking, sprinting, shooting, dying and respawning. Record Ping on both machines and whether motion pauses on the other screen. Leave with F8, rejoin and confirm the old seat is reusable. Change maps, close the host and check the listing disappears. Repeat with host and visitor swapped, then repeat with TUN enabled if applicable.

For the website, interrupt only signaling during play and verify both players can still move. Restore signaling and check from a third browser that one room returns with the right seat count. For Join Internet, reconnect the WAN and use a compatible server you may test. Record the build, OS, map, game and query ports, spawn and rejoin results. A directory entry or a UDP reply alone does not confirm a playable session.

## LAN7 verification

Run the local Wrangler setup in [the signaling guide](../cloudflare/bf2-signal/README.md), then run `node tests/lan7_browser.mjs`. Two independent Chrome profiles exercise automatic discovery, the challenge and status exchange, seat assignment, host signaling loss, republication, game datagram echo and seat release. The test uses a simulated BF2 responder. Actual map entry, spawning and movement on two computers still require the [LAN test plan](plan/Battlefield-2-1.50-local-multiplayer.md).

## Website client verification

During a sustained sequential read of a shared ZIP, Join Local visitors see the current file position, cumulative verified R2 range bytes and request count since the startup bundle finished, plus WebRTC statistics. The offset can jump or reset across files. It is not a percentage of the entire join. RX and TX count DataChannel messages, including query traffic. Inbox drops count rejected messages in the shared receive queue. A connected channel alone does not indicate BF2 admission.

The visitor reads ahead up to 32 pages after three consecutive pages in one shared archive. The same cache, digest checks, demand priority and generation cancellation apply. Run `node tests/r2/verification.mjs` and `node tests/r2/scheduler.mjs` to check batching and the separate live and test execution limits. For a two-device check, keep the host alive past the previous failure time and compare cold and warm joins on Dalian Plant. Record the last filename, position, R2 totals and channel counters if loading stalls.
