# Getting Arena Strike rated correctly by web filters

Home and school filters decide what to block by looking each address up in a few rating lists. An address with no rating, or one rated "hosting" (as `supabase.co` often is), is blocked by default on strict settings. As the site owner you can ask each list to review your addresses and rate them **Games**. Reviews are free and usually take one to three business days.

## Addresses to submit

- `barebonesshooters.github.io` (the game)
- `bjwjkhkfbismtipworth.supabase.co` (accounts)
- your account-proxy domain, once it exists (see `tools/account-proxy/worker.js`)

Suggested category: **Games**. One-line description: *"Free browser 3D arena shooter with optional accounts for saving progress; no chat, no ads, no gambling."* Edit the description if the game changes.

## Where to submit

| Rating list | Used by | How |
|---|---|---|
| Cisco Talos | Cisco Umbrella / OpenDNS (many home and ISP filters) | talosintelligence.com, Reputation Center > Support > Web categorization ticket (free Cisco account) |
| Fortinet FortiGuard | FortiGate routers, many schools and ISPs | fortiguard.com/webfilter, look up the address, then "Request a Review" |
| Palo Alto Networks | Palo Alto firewalls | urlfiltering.paloaltonetworks.com (Test A Site), suggest a new category |
| Cloudflare | Cloudflare for Families (1.1.1.3), Zero Trust | radar.cloudflare.com, look up the domain, "Request a categorization change" |
| CleanBrowsing | CleanBrowsing family DNS | email support@cleanbrowsing.org with the addresses |
| Securly, GoGuardian, Lightspeed | school filters | only a school admin can file these; point schools to `connect.html` |

## Players

The game tells blocked players to continue as a guest. `connect.html` (live at `/ArenaStrike/connect.html`) lists the addresses a parent or IT team can allow.
