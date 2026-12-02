---
description: Reach the DoFlow Console from outside your LAN over a private mesh overlay, bound to the overlay IP, with ACL, node-signing and key-expiry guidance.
---
# Reach the Console away from home

The DoFlow Console serves a phone on one private address of your machine. To reach it from another
network, put the phone and the machine on a private overlay network (a mesh VPN such as Tailscale, or
WireGuard) and start the Console on the machine's overlay address. This page covers that path only.
The Console's flags, pairing and security model are in
[`console/README.md`](https://github.com/khoavu882/do-flow/blob/develop/console/README.md); the launcher's
command line is in [Reference](reference.md) under `doflow ui`.

Each Console fact below names the file and the function, flag or README section it comes from. Where a
statement is my conclusion and not something a source says, the page marks it as an inference. Where the
source does not state a fact, the page says so.

## What you need

- An overlay that gives the machine running the Console an address in one of the ranges the Console
  accepts: RFC1918 (`10/8`, `172.16/12`, `192.168/16`), `100.64.0.0/10`, or IPv6 unique-local
  (`isPrivateAddress` in `console/src/server.ts`). Tailscale gives each device a `100.x` address in that
  CGNAT range (Tailscale, "100.x addresses").
- The overlay client running on the machine and on the phone, both logged in.
- The overlay's address of the machine, as an IP literal, taken from the overlay client or its admin
  console. DoFlow does not run or read the overlay client.

Nothing in DoFlow depends on a vendor client or API. The Console only checks the address you give it.
Vendor names do appear in the source as examples: `console/src/lan-address.ts` lists Tailscale,
WireGuard and ZeroTier interface names to skip, the address error in `console/src/server.ts` says
"Tailscale CGNAT", and the Console README names them. None of those is a call into a vendor product.

## Bind the Console to the overlay address

```bash
doflow ui --lan --listen-address <overlay IP>
```

What the Console does with that address, from source:

- **The flag exists today.** `--listen-address <IP>` is a documented flag that takes effect with
  `--lan` (`console/README.md`, "Run it", flag table; `parseFlags` in `console/src/main.ts`). `doflow ui`
  passes it through to the Console (`src/cli/commands/ui.ts`).
- **It listens on that one address.** `createServer` in `console/src/server.ts` calls
  `server.listen(port, host)` with the address you gave, not a wildcard.
- **It must be an IP literal.** A DNS name is refused in `parseFlags`, which exits 2. This includes a
  MagicDNS-style name.
- **It must be private and assigned.** `parseFlags` also runs `remoteAddressError`
  (`console/src/server.ts`), which refuses an address that is not RFC1918, `100.64.0.0/10` or IPv6
  unique-local, and one that is not assigned to a local network interface. Wildcard and public addresses
  fail the first test (`console/README.md`, flag table). Start the overlay client before the Console, or
  the address is not yet assigned and the Console refuses it.
- **The flag is required for a `100.64.0.0/10` address and for a virtual-named interface.** Without
  `--listen-address`, `chooseLanAddress` (`console/src/lan-address.ts`) never chooses a `100.64.0.0/10`
  address and skips interfaces whose names look virtual (`tun`, `utun`, `wg`, `tailscale`, `zt` and
  others, and Windows names containing WireGuard, Tailscale or ZeroTier). It does choose an RFC1918
  address on an interface with an ordinary name, if that is the only such address. An overlay that
  assigns an RFC1918 address to an ordinarily named interface may therefore be picked automatically.
  Pass the flag anyway, so the choice does not depend on interface names (that advice is mine).
- **The port.** The Console tries the port this project last used, then the first free one of 47380 to
  47399. `--port` overrides that and is the only port tried (`console/src/main.ts`, `LAN_PORTS` and the
  start-up loop; `console/README.md`, flag table). The pairing block it prints carries the address and
  the port.
- **Host and Origin are exact.** `decide` in `console/src/server.ts` answers 421 unless the `Host` header
  (compared case-insensitively) is the bound `<address>:<port>`. When the port is 443, `Host` without
  the port is accepted as well (`allowedAuthorities`). An IPv6 address is written in brackets, for
  example `[fd00::1]:47380` (`urlHost`). Proxy headers are not trusted (`console/README.md`, "Security
  model"). Reach the Console by the IP literal, never by a name.
- **The certificate follows the address.** The Console issues a self-signed certificate with the IP as
  its subject alternative name, one per address (`ensureCertificate` in `console/src/lan-cert.ts`;
  `console/README.md`, "Pair a phone", step 2). A native client pins that certificate. A browser does
  not pin it: you compare the fingerprint by eye once, before you continue past the warning
  (`console/README.md`, "Pair a phone", steps 3 and 5). A reissued certificate means a device that
  pinned the old fingerprint pairs again (step 2).

Inference, not from source: a certificate is issued per address, so I expect a phone paired while the
Console ran on your LAN address to need pairing again on the overlay address, and again if the overlay
address changes. Starting the Console on the overlay address from the first pairing, also at home, would
avoid that; I did not test any of this.

Pair the phone over the overlay as in the README's "Pair a phone" section: compare the fingerprint in the
terminal block with the one the phone shows before you continue past its certificate warning.

Source does not state what the Console does when the overlay interface goes down or its address
disappears while it runs. Check this on your own setup before you rely on it, and restart the Console
after the overlay reconnects.

## Limit who can reach the port

A paired phone with the `control` scope can decide gates, close runs, cancel workers and start a session
in a checkout of your machine (`console/README.md`, "Actions"). Only a device paired through a native
client can hold `control` (`console/README.md`, "Pair a phone", step 5). The README ties a device's
rights to its scope, and I found nothing in it that changes them by network path. My inference is that
a device has the same rights over the overlay as on your LAN, so restrict the network path as well as the
pairing.

In Tailscale, the default tailnet policy enables communication between all devices, and a policy with
no `acls` section gets the same allow-all policy (Tailscale, "Manage permissions using ACLs"). That is
Tailscale's default; I read nothing about other overlays' defaults, so check yours. Replace Tailscale's
default with a rule that lets only the phone reach only the machine's Console port range. A Tailscale
ACL of that shape, with placeholder addresses:

```json
{
  "acls": [
    {
      "action": "accept",
      "src": ["<phone's tailnet IP>"],
      "proto": "tcp",
      "dst": ["<machine's tailnet IP>:47380-47399"]
    }
  ]
}
```

The `src`, `proto` and `dst` fields, the `<host>:<ports>` form of `dst` and the `1000-2000` form of a port
range are from Tailscale's policy-file syntax reference. The same page says to prefer grants over
ACLs; this page does not cover grant syntax. Edit the policy in the vendor's admin console. DoFlow does not
change it. If you start the Console with `--port`, use that port in the rule.

Tailscale ACLs are deny by default and directional, so this rule does not let the machine reach the
phone. The ACL page also says ACLs "do not affect what a device can or cannot access on its local
network". That sentence is about a device's own access to its local network. It does not tell you
whether another device on the machine's LAN can reach the Console. The Console listens on the one
address you gave it (`createServer`), and that bind is the only restriction the source shows. Whether an
operating system that accepts a local IP on another interface would let a LAN device reach the overlay
address is untested here. If that matters, add a host firewall rule for the Console's port.

Other overlays have their own rules. With self-hosted WireGuard, a peer's allowed address range and the
machine's firewall play this part. This page does not give their syntax.

## Sign nodes: Tailnet Lock

Without Tailnet Lock, the Tailscale coordination server distributes the public node keys of new devices
to their peers. With Tailnet Lock, a new device's key must carry a signature from a trusted signing node,
and peers check it before they allow a connection. The vendor frames this as protection if Tailscale
were malicious or its infrastructure compromised: even then, attackers cannot send or receive traffic in
your tailnet (Tailscale, "Tailnet Lock").

My inference, not the vendor's statement: the same signature requirement should also stop someone who
only controls your login from adding a device that carries no signature. The vendor page does not
describe that case.

From the vendor's documentation:

- You must select at least two signing nodes to enable the lock.
- An Android device cannot be a signing node, so a phone that runs Android needs a second device
  (a computer, or an iOS device) among the signers.
- Tailnet Lock and device approval cannot be enabled together.
- Enabling it shows ten disablement secrets once. Store them; if you lose them and gave none to vendor
  support, the tailnet cannot be recovered.
- Tailnet Lock is not on by default, and signing keys live on the signing devices.
- After enabling it, `tailscale lock status` on each node lists the trusted signing keys; all nodes
  should show the same set.
- On the fetch date below, the page said Tailnet Lock is available for the Personal and Enterprise
  plans.

If you have no second device that can sign, you cannot enable the lock. A device added without your
knowledge is then still possible. The ACL above still applies to such a device: it reaches the Console
port only if a rule names it, and the example rule names the phone only.

For self-hosted WireGuard, the quickstart generates keys with `wg genkey` and `wg pubkey` and sets each
peer's public key with `wg set` or a config file. My conclusion from that, not a statement of the
quickstart: keys are exchanged by hand and no coordination service adds a device for you.

## Key expiry

A mesh overlay's device keys expire. In Tailscale the default expiry depends on your domain setting; new
domains are set to 180 days, and an admin can choose 1 to 180 days. After expiry, connections to and
from that device stop working until it reauthenticates. A device that has a tag applied and is
authenticated for the first time has key expiry disabled by default. You can disable or enable expiry per
device in the admin console (Tailscale, "Key expiry"). The vendor names trusted servers as a case for
disabling it.

For this use:

- Disable expiry on the machine that runs the Console, unless its tag already did. When its key expires,
  the phone can no longer reach it, and DoFlow does not watch the overlay client, so nothing in DoFlow
  says why.
- Leave the default expiry on the phone, so a lost phone stops working on its own.
- If a key does expire, `tailscale up --force-reauth` renews it on a machine you are at. The vendor warns
  not to run it over a remote session that depends on the overlay.

Key expiry on the overlay is separate from the Console's own credentials. A Console device credential ends
after 30 days without use or when you revoke it (`console/README.md`, "Pair a phone", steps 4 and 6). When
a phone is lost, do both: `doflow ui --action revoke --device <id>` (list ids with
`doflow ui --action devices`), and remove the device from the overlay.

## What not to do

- **Do not bind to `0.0.0.0` or any wildcard.** The Console refuses it (`remoteAddressError` in
  `console/src/server.ts`; `console/README.md`, flag table). Do not try to get around that with a proxy
  on a wildcard address.
- **Do not publish the Console on a public name.** That includes a hosted tunnel, a public funnel
  feature of a mesh product (Tailscale Funnel is one: it routes internet traffic to a local service
  through a public Funnel URL, per the vendor page), a reverse proxy with a public certificate, and a
  router port forward. The reasons the source gives:
  - The pairing limit is counted per client address, 5 refused codes per address in 10 minutes
    (`FAILS_PER_ADDRESS` and `WINDOW_MS` in `console/src/device-auth.ts`; `console/README.md`, "Pair a
    phone", residual risks). The address is the connection's `remoteAddress`, and proxy headers are not
    trusted. Behind a front, the Console would see the front's address for every client, so all internet
    clients would share one bucket. This is an inference from those two facts; it was not tested.
  - The `control` scope needs a native client that pins the Console's certificate (`console/README.md`,
    "Pair a phone", step 5). A front with its own certificate replaces the certificate the phone sees, so
    the pin no longer protects it. Again an inference.
  - The security model describes private-address HTTPS only (`console/README.md`, "Security model").
    Source states no hardening for a public listener.
- **Do not use a name for the machine.** A MagicDNS or other name is refused by the flag (`parseFlags`)
  and gets 421 if sent as `Host` (`decide`).
- **Do not share the machine** into other tailnets. Sharing was not researched for this page, and source
  states nothing about how the Console behaves with it.
- **Do not leave Tailscale's default allow-all policy** on a tailnet that holds the machine.
- **Do not pair a `control` device from a browser.** A browser-paired device is `view` only
  (`console/README.md`, "Pair a phone", step 5).

## What is not proven

- No part of this was run end to end over an overlay with a phone. The claim that the Console binds to a
  tunnel interface's address and serves a phone through it follows from the wording of the address check
  (`remoteAddressError`, `isAssignedAddress` in `console/src/server.ts`), not from a test.
- Source does not state the Console's behaviour when the overlay interface goes down mid-run, and it does
  not state any behaviour tied to the overlay's key expiry.
- The IPv6 unique-local range is accepted by the check (`isPrivateAddress`). This page does not cover
  whether an overlay assigns such an address to your machine.
- The statements marked as inference above (re-pairing per address, the same rights over the overlay,
  Tailnet Lock against a login compromise, the shared pairing bucket behind a front, the pin lost behind
  a front, a LAN device reaching the overlay address) are conclusions, not source statements, and none
  was tested.
- Vendor facts are what I read on the Tailscale and WireGuard pages listed below on 2026-12-02, the date
  the system clock gave when I fetched them. Vendor plans, limits and syntax change; check them before
  relying on them.

## Vendor documentation

- [Tailscale: Manage permissions using ACLs](https://tailscale.com/kb/1018/acls)
- [Tailscale: Syntax reference for the tailnet policy file](https://tailscale.com/docs/reference/syntax/policy-file)
- [Tailscale: Tailnet Lock](https://tailscale.com/kb/1226/tailnet-lock)
- [Tailscale: Key expiry](https://tailscale.com/kb/1028/key-expiry)
- [Tailscale: 100.x addresses](https://tailscale.com/kb/1015/100.x-addresses)
- [Tailscale: Funnel](https://tailscale.com/kb/1223/funnel)
- [WireGuard quickstart](https://www.wireguard.com/quickstart/)
