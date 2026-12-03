// Registers Klinik Sehat's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Each action wraps a method on App.page, the page object script.js exports, so the
// assistant and the page's own forms share one set of rules. This module imports
// script.js by the same URL index.html loads it from, so both use the same page state.
import { App } from "./script.js";

/**
 * Describes the clinic page's operations as actions the agents can call.
 *
 * The runtime checks arguments against inputSchema before execute runs, and asks the
 * visitor to confirm "irreversible" actions first. Operations refuse bad input by
 * returning {ok: false, reason, field} and change nothing then.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.getSlotsAction());
    actions.register(SiteActions.saveDraftAction());
    actions.register(SiteActions.bookAppointmentAction());
    actions.register(SiteActions.cancelAppointmentAction());
    actions.register(SiteActions.getBookingAction());
  }

  /**
   * Describe the read action that returns the page's data and current state.
   *
   * :return: The action definition.
   */
  static readStateAction() {
    return {
      name: "get_clinic_state",
      description: "Read the services (ids, names, durations, demo fees, specialties), the doctors with their sessions, the bookable range, this tab's demo bookings with their version, the booking form draft and the page's facts with links: opening hours, address and phone, what the clinic cannot do and partner pharmacy link. Call it before answering about any of these, and again in each turn that needs it: the visitor can also use the page.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.readState,
    };
  }

  /**
   * Return a fresh copy of the page state.
   *
   * :return: The page state as plain JSON data.
   */
  static readState() {
    return App.page.getState();
  }

  /**
   * Describe the read action that lists one doctor's slots on one date.
   *
   * :return: The action definition.
   */
  static getSlotsAction() {
    return {
      name: "get_slots",
      description: "Read the 30-minute slots of one doctor on one date, with availability. Call it when the visitor asks about a time, before offering one. Returns the slots, or an empty list when the doctor does not work that day. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["doctorId", "date"],
        properties: {
          doctorId: {
            type: "string",
            enum: App.doctorIds(),
            description: "Doctor id from website_get_clinic_state.",
          },
          date: {
            type: "string",
            format: "date",
            description: "The date as YYYY-MM-DD, within the bookable range.",
          },
        },
      },
      execute: SiteActions.getSlots,
    };
  }

  /**
   * List the slots through the site's own function.
   *
   * :param args: The validated arguments with a doctor id and a date.
   * :return: The slots, or {ok: false, reason} when the input is refused.
   */
  static getSlots(args) {
    const slots = App.page.slotsFor(args.doctorId, args.date);
    if (slots === null) {
      const doctor = App.findDoctor(args.doctorId);
      const name = doctor === null ? "That doctor" : doctor.name;
      return App.refusal(`${name} does not work on ${App.dayName(args.date)}.`, "date");
    }
    return {
      ok: true,
      doctorId: args.doctorId,
      date: args.date,
      day: App.dayName(args.date),
      slots: slots,
    };
  }

  /**
   * Describe the write action that fills the booking form without booking.
   *
   * :return: The action definition.
   */
  static saveDraftAction() {
    return {
      name: "save_booking_draft",
      description: "Fill the booking form with the visitor's service, doctor, date, time and details, without booking anything. Call it only when the visitor asks, with ids and a date from website_get_clinic_state. Checks the service, doctor, date, time and name, but not whether the slot is still free: the booking checks that again. Returns the draft.",
      // "write" runs immediately. Use it only for changes the visitor can undo on the page.
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["serviceId", "doctorId", "date", "time", "name"],
        properties: {
          serviceId: {
            type: "string",
            enum: App.serviceIds(),
            description: "Service id from website_get_clinic_state.",
          },
          doctorId: {
            type: "string",
            enum: App.doctorIds(),
            description: "Doctor id from website_get_clinic_state.",
          },
          date: {
            type: "string",
            format: "date",
            description: "The date as YYYY-MM-DD, within the bookable range.",
          },
          time: {
            type: "string",
            minLength: 5,
            maxLength: 5,
            description: "The time as HH:MM, such as 09:30.",
          },
          name: {
            type: "string",
            minLength: 1,
            maxLength: 80,
            description: "The name the visitor gave.",
          },
          phone: {
            type: "string",
            maxLength: 20,
            description: "The visitor's phone number, if they gave one.",
          },
          notes: {
            type: "string",
            maxLength: 200,
            description: "Notes for the clinic, if the visitor gave any.",
          },
        },
      },
      execute: SiteActions.saveDraft,
    };
  }

  /**
   * Fill the form through the site's own draft function.
   *
   * :param args: The validated arguments.
   * :return: The draft, or {ok: false, reason} when the site refuses it.
   */
  static saveDraft(args) {
    return App.page.saveBookingDraft(args);
  }

  /**
   * Describe the irreversible operation that books the appointment.
   *
   * :return: The action definition.
   */
  static bookAppointmentAction() {
    return {
      name: "book_appointment",
      description: "Book a demo appointment for the current draft or the details the visitor gave. First ask for the service, doctor, date, time and name. In the turn you call it, first call website_get_clinic_state and wait for its result: this needs its current version, and results from earlier turns are not kept. The browser asks the visitor to confirm. The site refuses a stale expectedVersion or a taken slot. Returns the booking receipt with its code.",
      // "irreversible" makes the runtime open a confirmation dialog before execute runs.
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["serviceId", "doctorId", "date", "time", "name", "expectedVersion"],
        properties: {
          serviceId: {
            type: "string",
            enum: App.serviceIds(),
            description: "Service id from website_get_clinic_state.",
          },
          doctorId: {
            type: "string",
            enum: App.doctorIds(),
            description: "Doctor id from website_get_clinic_state.",
          },
          date: {
            type: "string",
            format: "date",
            description: "The date as YYYY-MM-DD, within the bookable range.",
          },
          time: {
            type: "string",
            minLength: 5,
            maxLength: 5,
            description: "The time as HH:MM, such as 09:30.",
          },
          name: {
            type: "string",
            minLength: 1,
            maxLength: 80,
            description: "The name the visitor gave.",
          },
          phone: {
            type: "string",
            maxLength: 20,
            description: "The visitor's phone number, if they gave one.",
          },
          notes: {
            type: "string",
            maxLength: 200,
            description: "Notes for the clinic, if the visitor gave any.",
          },
          expectedVersion: {
            type: "integer",
            minimum: 0,
            description: "The latest version in this turn: from website_get_clinic_state.",
          },
        },
      },
      execute: SiteActions.bookAppointment,
    };
  }

  /**
   * Book through the same function the page's own form uses.
   *
   * :param args: The validated, visitor-confirmed arguments.
   * :return: The booking receipt, or {ok: false, reason} when the site refuses the booking.
   * :raises Error: Only on an unexpected failure; the runtime then reports "unknown".
   */
  static bookAppointment(args) {
    return App.page.bookAppointment(args);
  }

  /**
   * Describe the irreversible operation that cancels an appointment.
   *
   * :return: The action definition.
   */
  static cancelAppointmentAction() {
    return {
      name: "cancel_appointment",
      description: "Cancel a demo appointment by its code, such as KS-0001. First ask for the code. The browser asks the visitor to confirm. Returns the cancelled booking. A cancelled booking cannot be restored: book again instead.",
      // "irreversible" makes the runtime open a confirmation dialog before execute runs.
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["code"],
        properties: {
          code: {
            type: "string",
            minLength: 1,
            maxLength: 20,
            description: "The booking code the visitor gave, such as KS-0001.",
          },
        },
      },
      execute: SiteActions.cancelAppointment,
    };
  }

  /**
   * Cancel through the same function the page's own form uses.
   *
   * :param args: The validated, visitor-confirmed arguments with the booking code.
   * :return: The cancellation receipt, or {ok: false, reason} when the site refuses it.
   */
  static cancelAppointment(args) {
    return App.page.cancelAppointment(args);
  }

  /**
   * Describe the read action that looks up one booking.
   *
   * :return: The action definition.
   */
  static getBookingAction() {
    return {
      name: "get_booking",
      description: "Look up one of this tab's demo bookings by its code and the visitor's name, such as KS-0001 and Maya. Call it when the visitor asks about their booking. Returns the booking, or ok false when nothing matches both. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["code", "name"],
        properties: {
          code: {
            type: "string",
            minLength: 1,
            maxLength: 20,
            description: "The booking code the visitor gave, such as KS-0001.",
          },
          name: {
            type: "string",
            minLength: 1,
            maxLength: 80,
            description: "The name the visitor gave for the booking.",
          },
        },
      },
      execute: SiteActions.getBooking,
    };
  }

  /**
   * Look up the booking through the site's own function.
   *
   * :param args: The validated arguments with a code and a name.
   * :return: The booking, or {ok: false, reason} when nothing matches.
   */
  static getBooking(args) {
    return App.page.getBooking(args);
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
