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

Each Console fact below names the file and line it comes from, in the checkout this page was written
against. Where the source does not state a fact, the page says so.

## What you need

- An overlay that gives the machine running the Console an address in one of the ranges the Console
  accepts: RFC1918 (`10/8`, `172.16/12`, `192.168/16`), `100.64.0.0/10`, or IPv6 unique-local
  (`console/src/server.ts:45-60`). Tailscale gives each device a `100.x` address in that CGNAT range (Tailscale, "100.x addresses").
- The overlay client running on the machine and on the phone, both logged in.
- The overlay's address of the machine, as an IP literal, taken from the overlay client or its admin
  console. DoFlow does not run or read the overlay client.

No vendor is named in DoFlow's code. Tailscale, Headscale and WireGuard appear here as examples.

## Bind the Console to the overlay address

```bash
doflow ui --lan --listen-address <overlay IP>
```

What the Console does with that address, from source:

- **The flag exists today.** `--listen-address <IP>` is a documented flag that takes effect with
  `--lan` (`console/README.md:41`; `console/src/main.ts:46`). `doflow ui` passes it through to the Console
  (`src/cli/commands/ui.ts:89`).
- **It listens on that one address.** The server calls `listen(port, host)` with the address you gave, not
  a wildcard (`console/src/server.ts:244`).
- **It must be an IP literal.** A DNS name is refused at flag parsing, which exits 2
  (`console/src/main.ts:124, 240-242`). This includes a MagicDNS-style name.
- **It must be private and assigned.** The same flag check refuses an address that is not RFC1918,
  `100.64.0.0/10` or IPv6 unique-local, and one that is not assigned to a local network interface
  (`console/src/main.ts:126-127`; `console/src/server.ts:71-76`). Wildcard and public addresses fail the first test
  (`console/README.md:41`). Start the overlay client before the Console, or the address is not yet
  assigned and the Console refuses it.
- **The automatic choice never picks it.** Without `--listen-address` the Console skips tunnel and VPN
  interfaces and never chooses a `100.64.0.0/10` address, so the flag is required
  (`console/src/lan-address.ts:3-12`; `console/README.md:63`).
- **The port.** The Console tries the port this project last used, then the first free one of 47380 to 47399.
  `--port` overrides that and is the only port tried (`console/src/main.ts:41, 188-189`;
  `console/README.md:39`). The pairing block it prints carries the address and the port.
- **Host and Origin are exact.** A request is answered 421 unless its `Host` header is the bound
  `<address>:<port>` (`console/src/server.ts:82-86, 132`). Proxy headers are not trusted
  (`console/README.md:86`). Reach the Console by the IP literal, never by a name.
- **The certificate and the pin follow the address.** The Console issues a self-signed certificate with the
  IP as its subject alternative name, one per address, and a device pins that certificate's fingerprint
  (`console/src/lan-cert.ts:3-5, 66`; `console/README.md:64`). Always start the Console on the overlay
  address, also when you are at home, and the phone pairs once. If the machine's overlay address ever changes,
  start the Console on the new address and pair the phone again.

Pair the phone over the overlay as in the README's "Pair a phone" section (`console/README.md:59-68`):
compare the fingerprint in the terminal block with the one the phone shows before you continue past
its certificate warning.

Source does not state what the Console does when the overlay interface goes down or its address
disappears while it runs. Check this on your own setup before you rely on it, and restart the Console
after the overlay reconnects.

## Limit who can reach the port

A paired phone with the `control` scope can decide gates, close runs, cancel workers and start a session
in a checkout of your machine (`console/README.md:96-105`). Only a device paired through a native client can
hold `control` (`console/README.md:67`). Over the overlay such a device has the same rights as on your
LAN, so restrict the network path as well as the pairing.

Most mesh overlays let every device reach every other by default. In Tailscale, the default tailnet policy
allows all devices to talk to each other, and a policy with no `acls` section is the same allow-all
(Tailscale, "Manage permissions using ACLs"). Replace that with a rule that lets only the phone reach
only the machine's Console port range. A Tailscale ACL of that shape, with placeholder addresses:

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

Tailscale ACLs are deny by default and directional, so this rule does not let the machine reach the phone.
They do not govern traffic on your local network. That is not a path to the Console, because the Console
listens only on the overlay address (`console/src/server.ts:244`).

Other overlays have their own rules. With self-hosted WireGuard, a peer's allowed address range and the
machine's firewall play this part. This page does not give their syntax.

## Sign nodes: Tailnet Lock

Without node-signing, the overlay's coordination service decides which devices join the network. With
Tailnet Lock, a new device's key must be signed by a trusted signing node before peers accept it
(Tailscale, "Tailnet Lock"). That keeps the coordination service, or an attacker who controls your
login, from adding a device that could then reach the Console port.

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

If you have no second device that can sign, you cannot enable the lock and the risk of a device added
without your knowledge remains. The ACL above still applies to such a device: it reaches the Console
port only if a rule names it, and the example rule names the phone only.

This page does not state which vendor plans include Tailnet Lock. Check the plan you use.

For self-hosted WireGuard, peers are set up by exchanging public keys by hand (WireGuard quickstart), so
no coordination service adds a device for you.

## Key expiry

A mesh overlay's device keys expire. In Tailscale the default is 180 days, after which connections to
and from that device stop working until it reauthenticates; you can disable expiry per device in the
admin console (Tailscale, "Key expiry"). The vendor names trusted servers as a case for disabling it.

For this use:

- Disable expiry on the machine that runs the Console. When its key expires, the phone can no longer
  reach it, and DoFlow does not watch the overlay client, so nothing in DoFlow says why.
- Leave the default expiry on the phone, so a lost phone stops working on its own.
- If a key does expire, `tailscale up --force-reauth` renews it on a machine you are at. The vendor warns
  not to run it over a remote session that depends on the overlay.

Key expiry on the overlay is separate from the Console's own credentials. A Console device credential ends
after 30 days without use or when you revoke it (`console/README.md:66, 68`). When a phone is lost, do both:
`doflow ui --action revoke --device <id>` (list ids with `doflow ui --action devices`), and remove the
device from the overlay.

## What not to do

- **Do not bind to `0.0.0.0` or any wildcard.** The Console refuses it (`console/src/server.ts:71-76`;
  `console/README.md:41`). Do not try to get around that with a proxy on a wildcard address.
- **Do not publish the Console on a public name.** That includes a hosted tunnel, a public funnel
  feature of a mesh product (Tailscale Funnel is one), a reverse proxy with a public certificate, and a router
  port forward. The reasons the source gives:
  - The pairing limit is counted per client address, 5 refused codes per address in 10 minutes
    (`console/src/device-auth.ts:21-22, 117-141`; `console/README.md:77`). Behind a front, the Console sees the
    front's address for every client, so all internet clients share one bucket. This is an inference from
    those lines and from the proxy-header rule above; it was not tested.
  - The `control` scope needs a native client that pins the Console's certificate
    (`console/README.md:67`). A front with its own certificate replaces the certificate the phone sees, so
    the pin no longer protects it. Again an inference.
  - The security model describes private-address HTTPS only (`console/README.md:86`). Source states no
    hardening for a public listener.
- **Do not use a name for the machine.** A MagicDNS or other name is refused by the flag
  (`console/src/main.ts:124`) and gets 421 if sent as `Host` (`console/src/server.ts:132`).
- **Do not share the machine** into other tailnets. Sharing was not researched for this page, and source
  states nothing about how the Console behaves with it.
- **Do not leave the default allow-all policy** on a tailnet that holds the machine.
- **Do not pair a `control` device from a browser.** A browser-paired device is `view` only
  (`console/README.md:67`).

## What is not proven

- No part of this was run end to end over an overlay with a phone. The claim that the Console binds to a
  tunnel interface's address and serves a phone through it follows from the wording of the address check
  (`console/src/server.ts:71-76`), not from a test.
- Source does not state the Console's behaviour when the overlay interface goes down mid-run, and it does
  not state any behaviour tied to the overlay's key expiry.
- The IPv6 unique-local range is accepted by the check (`console/src/server.ts:53-58`). This page does not cover
  whether an overlay assigns such an address to your machine.
- Vendor facts come from Tailscale's pages as read on 2026-12-02 (the ACL, policy-file syntax, key-expiry
  and Tailnet Lock pages) and from the 2026-11-20 research for the rest. Vendor plans, limits and
  syntax change; check them before relying on them.

## Vendor documentation

- [Tailscale: Manage permissions using ACLs](https://tailscale.com/kb/1018/acls)
- [Tailscale: Syntax reference for the tailnet policy file](https://tailscale.com/docs/reference/syntax/policy-file)
- [Tailscale: Tailnet Lock](https://tailscale.com/kb/1226/tailnet-lock)
- [Tailscale: Key expiry](https://tailscale.com/kb/1028/key-expiry)
- [Tailscale: 100.x addresses](https://tailscale.com/kb/1015/100.x-addresses) (read on 2026-11-20, not
  re-read for this page)
- [WireGuard quickstart](https://www.wireguard.com/quickstart/)
