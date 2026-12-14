# Klinik Sehat — demo clinic (open agentic website)

A demo neighbourhood clinic site for the Cognizant Open Agentic Web Challenge.
All data is fictional: no real doctors work here, no real appointments are made,
and nothing on this page is medical advice. The assistant answers questions about
services and doctor schedules and makes demo appointment bookings. It cannot give
medical advice, a diagnosis, a dosage or a treatment recommendation.

**Live site:** https://klinik-sehat-qr2c.netlify.app/
**Partner pharmacy (live):** https://apotek-sehat-53dg.netlify.app/
**Demo video:** https://youtube.com/shorts/oBGp0nVLnRw
**Devpost entry:** https://devpost.com/software/klinik-sehat-apotek-sehat
**Agent Customs stamp:** Both agents hold a signed Agent Customs stamp: Klinik Sehat cleared 16/16 spec checks and Apotek Sehat 15/15, verified 14 Dec 2026. Stamp verification: [Klinik Sehat](https://montbaga.github.io/agent-customs/receipts/klinik-sehat-qr2c.netlify.app/klinik_sehat.json) · [Apotek Sehat](https://montbaga.github.io/agent-customs/receipts/apotek-sehat-53dg.netlify.app/apotek_sehat.json)

## Try it as a judge (2 minutes)

1. Open the live site above. The page itself (services, doctors, booking form,
   stock partner link) works with no key at all.
2. To talk to the assistant, expand **⚙ AI model settings** and connect your
   own Otari or OpenRouter key, then select **Save and start**. The default
   model is `moonshotai/kimi-k3`.
3. **Do the same on the partner pharmacy** (https://apotek-sehat-53dg.netlify.app/):
   each site keeps its own key per origin, so the cross-site call needs a key
   connected on **both** sites in the same browser.
4. Back on the clinic, ask exactly: **"Is paracetamol in stock at the pharmacy?"**
   A consent card naming **Apotek Sehat** and the exact request appears; tap
   **Allow** and the pharmacy's agent answers from its own live stock.
5. Then book a demo appointment (in chat or with the page form — you get a
   booking code such as `KS-0001`), and ask the assistant to check a medicine
   you name at the pharmacy for pickup after your visit. That is the second
   partner call, again behind a consent card. The assistant never suggests
   which medicine to take.

## Run it locally

From the `agentic-web` repository root (the spec repo the skill lives in):

```shell
node skills/agentify-website/scripts/serve_site.mjs <path-to-this-folder> --host 127.0.0.1 --port 8080
```

Then open http://127.0.0.1:8080/. The partner pharmacy must run on a different
host name for local checks (see "Linked site" below):

```shell
node skills/agentify-website/scripts/serve_site.mjs <path-to-apotek-sehat> --host 127.0.0.1 --port 8081 --open-as localhost
```

`python3 -m http.server` also serves one site, but sends no CORS header, so other
sites cannot call it.

## Try the assistant with your own key

Expand **⚙ AI model settings** on the page and paste an API key for the site's
default provider, or select **Connect with Otari** / **Connect with OpenRouter**.
Then select **Save and start**. The assistant sends the visitor's messages, and
the page data it reads, to the LLM provider the visitor picks. On `localhost`
and `127.0.0.1` the runtime also copies saved setups, keys included, into a
cookie for 180 days, so the settings follow you across local ports. Afterwards,
select **Delete setup** under **Advanced settings (optional)** and close the tab.
A hosted site keeps the key in that site's own browser storage only.

## Network URL

Live: https://klinik-sehat-qr2c.netlify.app/klinik_sehat.network.json
Local: http://127.0.0.1:8080/klinik_sehat.network.json

Other agent sites that call this site get no site tools, so their assistant
points to this site's page.

## Linked site

This site calls the partner pharmacy **Apotek Sehat** to check medicine stock:
live network URL https://apotek-sehat-53dg.netlify.app/apotek_sehat
(tool name `apotek_sehat`); locally it is http://localhost:8081/apotek_sehat.
A visitor who asks about medicine is shown a consent card naming Apotek Sehat
and the exact request before anything is sent. A calling site's visitor also
gets a card for each partner this network asks.

The two sites are hosted as two separate Netlify origins on purpose: partners
on the same origin get no consent card, and the consent card is the point of
the demo. If the live URLs ever change, update the partner URL in
`klinik_sehat.hocon` (`tools` and `link_labels`), its origin in
`agent-manifest.json` (`allowed_peers`) and in the pharmacy bridge's
`CALLERS`, rebuild both networks, and re-run `check_partner.mjs` on the
live URL.

## Files

- `index.html`, `styles.css`, `script.js` — the plain clinic page (services,
  doctors, demo booking form, booking look-up and cancellation).
- `site-actions.js` — the page's operations as agent actions
  (`get_clinic_state`, `get_slots`, `save_booking_draft`, `book_appointment`,
  `cancel_appointment`, `get_booking`).
- `site.js` — mounts the assistant, the greeting, and the confirmation dialog
  words for the booking and cancellation actions.
- `klinik_sehat.hocon` — the network source of truth; `klinik_sehat.network.json`
  is built from it.
- `agent-manifest.json`, `agent-mcp.json`, `.well-known/` — public deployment files.
- `links.json` — the site's links (partner pharmacy).
- `bridge/` — the action bridge other sites call: `action-bridge.html`,
  `agent-manifest.json`, `bridge-actions.js` (shares `get_clinic_state` with the
  pharmacy's origin only).
- `runtime/` — the agent runtime, copied unchanged from the skill.
- `tests/` — integration tests (`node --test "tests/*.test.mjs"`), run with no key
  and no model.

## Tests

```shell
node --test "tests/*.test.mjs"
```

23 tests: network validity, manifest/action match, shared-write callers, read
content, slots, draft write, booking dialog (confirm/decline/refused/partner
dialog/bundled forms), consent-card focus, page booking rules, booking look-up,
cancellation, and an approved booking through the tool matching the page form.
