# Getting Arena Strike past web filters: domain cost, steps, and what to send

Written 2026-12-10. The block page players see comes from the network's filter rating the **domain**, not from anything in the game's code. Code can make the game need fewer outside hosts and work offline; it cannot change a filter's rating. This page covers what the owner can legitimately do. It deliberately contains no proxy, mirror or bypass advice.

## Why the current address gets blocked

- `barebonesshooters.github.io` is shared hosting. Strict filters often block the "hosting/personal sites" category or anything "Uncategorized".
- Accounts use a Supabase host (`bjwjkhkfbismtipworth.supabase.co`), which filters often rate as hosting too.
- Fonts, Howler and PeerJS are now served from the game's own host (the Foundation project removed Google Fonts and cdnjs), so a school only has to allow the game host to reach the title screen. The account host above is loaded after the game is playable and is optional.

## Option A: stay on github.io and get the rating fixed (free)

1. Look up the current rating of the address in each vendor's lookup tool.
2. Submit a review request to each vendor (draft below). Routes found: Cisco Talos support ticket (https://support.talosintelligence.com/docs/submit-ticket/, free account needed, single-language requests are stated as answered within about a business day), Fortinet FortiGuard "Request a Review" (https://community.fortinet.com/fortigate-3/submitting-a-request-to-review-the-category-of-an-url-97269, turnaround unreliable), Palo Alto and Cloudflare reviews (see `UNBLOCK-REQUESTS.md`), Securly (admin side: https://support.securly.com/hc/en-us/articles/16528279303703-Filter-How-to-request-a-live-category-update-from-PageScan). Lightspeed and GoGuardian: only school admins can file; give them the IT note below.
3. Re-check after 2 to 4 weeks and resubmit if unchanged.

## Option B: a dedicated domain (about $10 to $15 a year for a .com)

Typical yearly prices, **from general knowledge, not verified in this research, check the registrar's price page**: .com about $10 to $15; .net about $12 to $18; .app about $14 to $20; .games often $25 to $45; .gg often $50 or more. A plain .com is the least likely to be treated oddly by filters [opinion, unverified].

Steps:
1. Pick a short name; check it is free and not someone's trademark.
2. Buy it from a registrar with free WHOIS privacy and no forced add-ons.
3. In the GitHub repo: Settings, Pages, Custom domain. Add DNS at the registrar: four `A` records for the apex (185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153) and a `www` CNAME to `barebonesshooters.github.io`; GitHub documents that DNS and HTTPS can take up to 24 hours (https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site). Tick "Enforce HTTPS". This site deploys through GitHub Actions, where a `CNAME` file is ignored; the setting lives in Pages.
4. Update `canonical`, `og:` URLs and `siteUrl` in `js/supabase-config.js`, and add the new address to the Supabase Auth allowed redirect URLs.
5. Test whether the old github.io address redirects to the new one (not confirmed here). Keep the old address working for months.
6. Submit the new domain to the vendors straight away.

**The catch:** filters treat brand-new domains specially. Palo Alto about 32 days, Fortinet about 10, Cloudflare and DNSFilter about 30 (sources in the research digest). A strict school may block the new domain as "newly registered" for the first month and block "uncategorized" after that until reviewed. So: buy early, categorise early, and do not announce it to schools until about 35 days have passed. A custom domain is therefore not an instant fix; it gives the owner a clean, categorisable identity that is not shared with every GitHub project.

Supabase's own custom-domain add-on is a separate, paid feature [unverified here]; the existing account fallback stays as is.

## What the code will do (Foundation project)

Self-host fonts, Howler and PeerJS; offline play after one load; an in-game connection check; a clearer school/IT page; `robots.txt`, `sitemap.xml`, About, Privacy and Contact pages, and structured data so crawlers can classify the site as a game.

## Draft review request (about 120 words, fill the brackets)

> Hello, I run a free, ad-free browser 3D shooter at [URL]. It has no ads, no purchases and no downloads. Outside connections are limited to: [list after the audit]. Optional accounts use Supabase and optional online parties use a WebRTC broker; both are optional and the game plays without them. Privacy policy: [URL]. Contact: [email]. Age rating: [rating]. Our intended category is Games / Entertainment, not Proxy, Hosting, Newly Registered or Uncategorized. The site has been live since [date]. Could you review and update the category? Thank you.

## Draft note a student or parent can forward to school IT (about 150 words)

> Hello IT team, a student asked me to pass this on. [URL] is a free, ad-free browser 3D shooter. It has no ads, downloads or purchases and is hosted on GitHub Pages. Its optional features use two outside services: Supabase for optional sign-in and a WebRTC broker for optional online play; the game works without them. Privacy policy: [URL]. Developer contact: [email]. Please check whether the site is categorised as Games or Uncategorized in your filter. If you consider it suitable, could you allowlist the exact domain [URL] for student use? Thank you for your time.

## Not covered on purpose

Proxies, mirrors, VPN-style tunnels, rotating domains, DNS tricks or anything else meant to defeat a filter. A school or company filter is the network owner's control; the legitimate paths are a correct category and an allowlist decision by whoever runs it.
