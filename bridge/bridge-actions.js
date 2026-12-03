// The actions this site shares with other agent sites, through its action bridge.
// The build names this file in bridge/agent-manifest.json. When another site's assistant
// calls this site, the bridge loads it in a hidden frame on this site's origin, which has
// no page. Only the names in the manifest's "actions.agentTools" reach a partner's agents.
//
// The read returns only what the public page shows: the services, doctors and the page's
// facts. No bookings are shared: they belong to one visitor.
import { App } from "../script.js";
// Parsing a page needs the runtime's Trusted Types policy where the site turns them on.
import { trustedHtml } from "../runtime/trusted-types.js";

/**
 * Shares this site's read with the partner sites that call its network: the services,
 * doctors, bookable range and page facts.
 *
 * A partner's agent calls it from the partner's page. Each read runs here, in a hidden
 * frame on this site's origin, with this site's own code.
 */
class BridgeActions {
  /**
   * The sites allowed to call this read, as exact origins with the port: the pharmacy
   * site, served on localhost:8081 for local checks. Before hosting, replace this with
   * the pharmacy's live origin.
   */
  static CALLERS = [
    "http://localhost:8081",
  ];

  /**
   * The site's page, for facts that only its HTML holds.
   */
  static PAGE = new URL("../index.html", import.meta.url).href;

  /**
   * Register the shared read with the bridge's registry.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(BridgeActions.readStateAction());
  }

  /**
   * Describe the shared read of the site's data and the page's facts.
   *
   * :return: The action definition.
   */
  static readStateAction() {
    return {
      // The page's own action has the same name and input, so the network's instructions
      // fit both.
      name: "get_clinic_state",
      description: "Read the services (ids, names, durations, demo fees, specialties), the doctors with their sessions, the bookable range and the page's facts with links: opening hours, address and phone, what the clinic cannot do and partner pharmacy link. Call it before answering about any of these. It never returns bookings: those belong to one visitor.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: BridgeActions.readState,
    };
  }

  /**
   * Read the site's data, and the facts that only the page's HTML holds.
   *
   * :return: A promise of the data and the page's facts.
   */
  static async readState() {
    const page = await BridgeActions.readPage(BridgeActions.PAGE);
    const today = App.today();
    return {
      today: today,
      services: App.servicesState(),
      doctors: App.doctorsState(),
      bookableRange: {
        from: today.date,
        to: App.dateString(App.addDays(App.now(), App.BOOKABLE_DAYS - 1)),
      },
      pageFacts: App.factsIn(page),
    };
  }

  /**
   * Fetch one of the site's pages and parse it, so its facts can be read as on the page.
   *
   * :param url: The page's address.
   * :return: A promise of the parsed document, with links resolved against the page.
   * :raises Error: When there is no DOMParser, or the page cannot be read.
   */
  static async readPage(url) {
    // Check first: Node has fetch but no DOMParser, so a test never sends a real request.
    if (typeof DOMParser === "undefined") {
      throw new Error("Reading the site's page needs a browser.");
    }
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`The site's page answered ${response.status}.`);
    }
    const page = new DOMParser().parseFromString(trustedHtml(await response.text()), "text/html");
    // A parsed page resolves links against this frame's address. A base element makes
    // them resolve against the page's own address, as they do on the page.
    const base = page.createElement("base");
    base.href = url;
    page.head.prepend(base);
    return page;
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
