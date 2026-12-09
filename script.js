// Klinik Sehat's page: the services, doctors, slots, booking form and bookings.
// The page's own forms and the assistant (site-actions.js and site.js) call the
// same methods on App.page, so both follow one set of rules.

/**
 * Runs the Klinik Sehat page and keeps its state in page memory.
 *
 * One instance, App.page, exists per page. Its operations check their whole input
 * first, refuse by returning {ok: false, reason, field} and change nothing then.
 * Focus moves and form resets stay in the page's own handlers, so the assistant
 * never moves focus or erases what the visitor typed. Bookings live only in this
 * tab: a fresh page starts with no bookings.
 */
export class App {
  /**
   * The services. Fees are integer cents (demo prices in USD). Each service lists
   * the specialties that may offer it.
   */
  static SERVICES = [
    { id: "general-checkup", name: "General Health Check-up", durationMin: 30, fee: 2500, specialties: ["General Practice"], description: "A routine check of blood pressure, heart rate, weight and general health with a general practitioner." },
    { id: "dental-check", name: "Dental Check-up", durationMin: 30, fee: 3000, specialties: ["Dentistry"], description: "Teeth and gum check, cleaning advice and a treatment plan with a dentist." },
    { id: "vaccination", name: "Vaccination Service", durationMin: 20, fee: 1500, specialties: ["General Practice", "Pediatrics"], description: "Routine vaccinations for children and adults, with a vaccination record." },
    { id: "lab-test", name: "Laboratory Test", durationMin: 15, fee: 2000, specialties: ["General Practice", "Dentistry", "Pediatrics"], description: "Blood and urine tests ordered during a visit. Results are given in person, never by chat." },
    { id: "pediatric-check", name: "Children's Health Check", durationMin: 30, fee: 2500, specialties: ["Pediatrics"], description: "Growth, development and immunisation check for children with a paediatrician." },
    { id: "health-screening", name: "Full Health Screening", durationMin: 60, fee: 8000, specialties: ["General Practice"], description: "A full screening: blood tests, heart check, vision and hearing, with a written summary." },
  ];

  /**
   * The doctors. Sessions list weekday numbers (0 Sunday .. 6 Saturday) with hours.
   */
  static DOCTORS = [
    { id: "anita-rahma", name: "Dr. Anita Rahma", specialty: "General Practice", sessions: [{ days: [1, 3, 5], start: "09:00", end: "12:00" }] },
    { id: "budi-santoso", name: "Dr. Budi Santoso", specialty: "General Practice", sessions: [{ days: [2, 4, 6], start: "09:00", end: "12:00" }] },
    { id: "sari-wulandari", name: "Dr. Sari Wulandari", specialty: "Dentistry", sessions: [{ days: [1, 2, 4], start: "13:00", end: "16:00" }] },
    { id: "dewi-lestari", name: "Dr. Dewi Lestari", specialty: "Pediatrics", sessions: [{ days: [3, 5, 6], start: "09:00", end: "12:00" }] },
  ];

  /**
   * How many days ahead a visitor may book, counting today.
   */
  static BOOKABLE_DAYS = 14;

  /**
   * Facts that only the page's HTML holds, by topic, with the id of the element that
   * holds each one.
   */
  static FACTS = {
    demo: "demo-note",
    openingHours: "opening-hours",
    visit: "visit-note",
    cannot: "cannot-note",
    partner: "partner-note",
  };

  /**
   * A time of day, as the page's time field gives it: HH:MM on a 24-hour clock.
   */
  static TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

  /**
   * A date, as the page's date field gives it: YYYY-MM-DD.
   */
  static DATE = /^\d{4}-\d{2}-\d{2}$/;

  /**
   * A phone number: digits, spaces and + ( ) - only.
   */
  static PHONE = /^[+0-9][0-9 ()-]*$/;

  /**
   * The page object that the page, site-actions.js and site.js share. Set once below.
   */
  static page = null;

  /**
   * A fixed clock for tests, as a date-time string such as "2026-12-03T09:00:00", or
   * null for the real clock.
   */
  static fixedNow = null;

  /**
   * Find the page's elements, build the form's options and render the page.
   */
  constructor() {
    this.bookings = [];
    this.bookingSeq = 0;
    // Goes up on every booking or cancellation, so a booking never uses slots the
    // visitor did not see. Filling the booking form does not change it.
    this.version = 0;
    this.latestBooking = null;
    this.draft = null;
    this.servicesList = document.querySelector("#services-list");
    this.doctorsList = document.querySelector("#doctors-list");
    this.bookingForm = document.querySelector("#booking-form");
    this.serviceSelect = document.querySelector("#service-select");
    this.doctorSelect = document.querySelector("#doctor-select");
    this.dateInput = document.querySelector("#date-input");
    this.timeSelect = document.querySelector("#time-select");
    this.nameInput = document.querySelector("#name-input");
    this.phoneInput = document.querySelector("#phone-input");
    this.notesInput = document.querySelector("#notes-input");
    this.bookingMessage = document.querySelector("#booking-message");
    this.bookingResult = document.querySelector("#booking-result");
    this.bookingsList = document.querySelector("#bookings-list");
    this.cancelForm = document.querySelector("#cancel-form");
    this.cancelCode = document.querySelector("#cancel-code");
    this.cancelMessage = document.querySelector("#cancel-message");
    this.buildSelectOptions();
    this.serviceSelect.addEventListener("change", this.onScheduleChange.bind(this));
    this.doctorSelect.addEventListener("change", this.onScheduleChange.bind(this));
    this.dateInput.addEventListener("change", this.onScheduleChange.bind(this));
    this.bookingForm.addEventListener("submit", this.onBookingSubmit.bind(this));
    this.cancelForm.addEventListener("submit", this.onCancelSubmit.bind(this));
    this.render();
  }

  /**
   * Return the current time, or the fixed test clock when one is set.
   *
   * :return: The current date and time.
   */
  static now() {
    return App.fixedNow === null ? new Date() : new Date(App.fixedNow);
  }

  /**
   * Format integer cents as the page shows them, such as "$25.00".
   *
   * :param cents: The amount in cents.
   * :return: The amount in US dollars.
   */
  static money(cents) {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(cents / 100);
  }

  /**
   * Find a service by id.
   *
   * :param id: The service id.
   * :return: The service, or null when no service has that id.
   */
  static findService(id) {
    for (const item of App.SERVICES) {
      if (item.id === id) {
        return item;
      }
    }
    return null;
  }

  /**
   * Find a doctor by id.
   *
   * :param id: The doctor id.
   * :return: The doctor, or null when no doctor has that id.
   */
  static findDoctor(id) {
    for (const item of App.DOCTORS) {
      if (item.id === id) {
        return item;
      }
    }
    return null;
  }

  /**
   * List the service ids, for schemas that must name real ids.
   *
   * :return: The ids.
   */
  static serviceIds() {
    const ids = [];
    for (const item of App.SERVICES) {
      ids.push(item.id);
    }
    return ids;
  }

  /**
   * List the doctor ids, for schemas that must name real ids.
   *
   * :return: The ids.
   */
  static doctorIds() {
    const ids = [];
    for (const item of App.DOCTORS) {
      ids.push(item.id);
    }
    return ids;
  }

  /**
   * Build a refusal: nothing changed, and the reason says what to fix.
   *
   * :param reason: The message for the visitor.
   * :param field: The input the message is about.
   * :return: The refusal.
   */
  static refusal(reason, field) {
    return {
      ok: false,
      reason: reason,
      field: field,
    };
  }

  /**
   * Collapse the white space in page text, as a reader sees it.
   *
   * :param text: The text.
   * :return: The text on one line, trimmed.
   */
  static plain(text) {
    return String(text).replace(/\s+/g, " ").trim();
  }

  /**
   * Create an element with optional text and class. textContent keeps visitor input as data.
   *
   * :param tag: The tag name.
   * :param text: The text, or undefined for none.
   * :param className: The class, or undefined for none.
   * :return: The new element.
   */
  static element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) {
      node.textContent = text;
    }
    if (className) {
      node.className = className;
    }
    return node;
  }

  /**
   * Format a date as YYYY-MM-DD in local time.
   *
   * :param date: The date.
   * :return: The date as YYYY-MM-DD.
   */
  static dateString(date) {
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${day}`;
  }

  /**
   * Return a date some days after another, in local time.
   *
   * :param date: The starting date.
   * :param days: The days to add.
   * :return: The new date.
   */
  static addDays(date, days) {
    const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
    return next;
  }

  /**
   * Parse a YYYY-MM-DD date in local time, or null when it is not a real date.
   *
   * :param value: The date string.
   * :return: The date, or null.
   */
  static parseDate(value) {
    if (typeof value !== "string" || !App.DATE.test(value)) {
      return null;
    }
    const parts = value.split("-");
    const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (App.dateString(date) !== value) {
      return null;
    }
    return date;
  }

  /**
   * Describe today, worked out from the clock each time, since the page may stay open
   * past midnight.
   *
   * :return: The date as YYYY-MM-DD, the same day with its weekday, and the time as HH:MM.
   */
  static today() {
    const now = App.now();
    const hours = String(now.getHours()).padStart(2, "0");
    const minutes = String(now.getMinutes()).padStart(2, "0");
    return {
      date: App.dateString(now),
      day: new Intl.DateTimeFormat("en-US", {
        weekday: "long",
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(now),
      time: `${hours}:${minutes}`,
    };
  }

  /**
   * Describe a date with its weekday, for the model and the visitor.
   *
   * :param value: The date as YYYY-MM-DD.
   * :return: The date with its weekday, such as "Monday, Dec 7, 2026".
   */
  static dayName(value) {
    const date = App.parseDate(value);
    if (date === null) {
      return value;
    }
    return new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(date);
  }

  /**
   * Read the page's data and state for the assistant: today's date, the services and
   * doctors, the bookable range, this tab's bookings with their version, the booking
   * form draft and the page-only facts.
   *
   * :return: The state as plain JSON, with copies rather than live objects.
   */
  getState() {
    const today = App.today();
    return {
      today: today,
      services: App.servicesState(),
      doctors: App.doctorsState(),
      bookableRange: {
        from: today.date,
        to: App.dateString(App.addDays(App.now(), App.BOOKABLE_DAYS - 1)),
      },
      bookings: JSON.parse(JSON.stringify(this.bookings)),
      latestBooking: this.latestBooking === null ? null : JSON.parse(JSON.stringify(this.latestBooking)),
      draft: this.draft === null ? null : JSON.parse(JSON.stringify(this.draft)),
      version: this.version,
      pageFacts: this.pageFacts(),
    };
  }

  /**
   * Describe the services with fees as the page shows them.
   *
   * :return: One entry per service.
   */
  static servicesState() {
    const services = [];
    for (const item of App.SERVICES) {
      services.push({
        id: item.id,
        name: item.name,
        durationMin: item.durationMin,
        fee: App.money(item.fee),
        specialties: item.specialties.slice(),
        description: item.description,
      });
    }
    return services;
  }

  /**
   * Describe the doctors with their sessions in plain words.
   *
   * :return: One entry per doctor.
   */
  static doctorsState() {
    const doctors = [];
    for (const item of App.DOCTORS) {
      const sessions = [];
      for (const session of item.sessions) {
        const days = session.days.map((day) => ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][day]);
        sessions.push({
          days: days,
          hours: `${session.start}–${session.end}`,
        });
      }
      doctors.push({
        id: item.id,
        name: item.name,
        specialty: item.specialty,
        sessions: sessions,
      });
    }
    return doctors;
  }

  /**
   * Read the facts that only the page's HTML holds, with each link's address.
   *
   * :return: The facts by topic, each with its text and links.
   */
  pageFacts() {
    return App.factsIn(document);
  }

  /**
   * Read the page's facts from a document of the page: the page itself, or the copy the
   * action bridge fetches (bridge/bridge-actions.js).
   *
   * :param doc: The page's document.
   * :return: The facts by topic, each with its text and links.
   */
  static factsIn(doc) {
    const facts = {};
    for (const [topic, id] of Object.entries(App.FACTS)) {
      facts[topic] = App.fact(doc.querySelector(`#${id}`));
    }
    return facts;
  }

  /**
   * Read one page element's text and the address of each link in it.
   *
   * :param element: The element.
   * :return: The text and the links.
   */
  static fact(element) {
    const links = [];
    // textContent leaves out a link's address, so read each href too.
    for (const link of element.querySelectorAll("a")) {
      links.push({
        text: App.plain(link.textContent),
        href: link.href,
      });
    }
    return {
      text: App.plain(element.textContent),
      links: links,
    };
  }

  /**
   * List the 30-minute slots of one doctor on one date, with availability.
   *
   * :param doctorId: The doctor id.
   * :param date: The date as YYYY-MM-DD.
   * :return: The slots, or null when the doctor does not work that day.
   */
  slotsFor(doctorId, date) {
    const doctor = App.findDoctor(doctorId);
    const day = App.parseDate(date);
    if (doctor === null || day === null) {
      return null;
    }
    const weekday = day.getDay();
    for (const session of doctor.sessions) {
      if (!session.days.includes(weekday)) {
        continue;
      }
      const slots = [];
      const start = App.minutes(session.start);
      const end = App.minutes(session.end);
      for (let at = start; at + 30 <= end; at += 30) {
        const time = App.clock(at);
        slots.push({
          time: time,
          available: !this.slotTaken(doctorId, date, time),
        });
      }
      return slots;
    }
    return null;
  }

  /**
   * Read the minutes of a HH:MM time.
   *
   * :param time: The time as HH:MM.
   * :return: The minutes after midnight.
   */
  static minutes(time) {
    const parts = time.split(":");
    return Number(parts[0]) * 60 + Number(parts[1]);
  }

  /**
   * Format minutes after midnight as HH:MM.
   *
   * :param at: The minutes after midnight.
   * :return: The time as HH:MM.
   */
  static clock(at) {
    const hours = String(Math.floor(at / 60)).padStart(2, "0");
    const minutes = String(at % 60).padStart(2, "0");
    return `${hours}:${minutes}`;
  }

  /**
   * Say whether a slot already holds a confirmed booking.
   *
   * :param doctorId: The doctor id.
   * :param date: The date as YYYY-MM-DD.
   * :param time: The time as HH:MM.
   * :return: True when the slot is taken.
   */
  slotTaken(doctorId, date, time) {
    for (const booking of this.bookings) {
      if (booking.status === "confirmed" && booking.doctorId === doctorId && booking.date === date && booking.time === time) {
        return true;
      }
    }
    return false;
  }

  /**
   * Check a booking's inputs without changing anything: the service, the doctor, the
   * date, the time, the visitor's details and the version the visitor saw.
   *
   * :param args: The booking arguments.
   * :return: The checked details, or a refusal.
   */
  checkBooking(args) {
    const service = App.findService(args.serviceId);
    if (service === null) {
      return App.refusal(`The clinic has no service with the id "${args.serviceId}".`, "serviceId");
    }
    const doctor = App.findDoctor(args.doctorId);
    if (doctor === null) {
      return App.refusal(`The clinic has no doctor with the id "${args.doctorId}".`, "doctorId");
    }
    if (!service.specialties.includes(doctor.specialty)) {
      return App.refusal(`${doctor.name} is a ${doctor.specialty} doctor and does not offer ${service.name}.`, "doctorId");
    }
    const date = App.parseDate(args.date);
    if (date === null) {
      return App.refusal("Give the date as YYYY-MM-DD, such as 2026-12-07.", "date");
    }
    const today = App.dateString(App.now());
    const last = App.dateString(App.addDays(App.now(), App.BOOKABLE_DAYS - 1));
    if (args.date < today) {
      return App.refusal("That date is in the past. Pick today or a later date.", "date");
    }
    if (args.date > last) {
      return App.refusal(`Bookings open only until ${last}. Pick an earlier date.`, "date");
    }
    if (!App.TIME.test(args.time || "")) {
      return App.refusal("Give the time as HH:MM, such as 09:30.", "time");
    }
    const slots = this.slotsFor(args.doctorId, args.date);
    if (slots === null) {
      return App.refusal(`${doctor.name} does not work on ${App.dayName(args.date)}.`, "date");
    }
    const slot = slots.find((entry) => entry.time === args.time);
    if (slot === undefined) {
      return App.refusal(`${doctor.name} has no ${args.time} slot on ${App.dayName(args.date)}.`, "time");
    }
    if (!slot.available) {
      return App.refusal(`The ${args.time} slot with ${doctor.name} on ${App.dayName(args.date)} is already booked. Pick another time.`, "time");
    }
    const name = String(args.name || "").trim();
    if (name === "") {
      return App.refusal("Give your name for the booking.", "name");
    }
    const phone = String(args.phone || "").trim();
    if (phone !== "" && !App.PHONE.test(phone)) {
      return App.refusal("Give a phone number with digits, spaces and + ( ) - only.", "phone");
    }
    const notes = String(args.notes || "").trim();
    if (args.expectedVersion !== this.version) {
      return App.refusal("The bookings changed since you last looked. Check the free slots again.", "expectedVersion");
    }
    return {
      ok: true,
      service: service.name,
      doctor: doctor.name,
      date: args.date,
      day: App.dayName(args.date),
      time: args.time,
      fee: App.money(service.fee),
      name: name,
      phone: phone,
      notes: notes,
    };
  }

  /**
   * Book an appointment through the site's own check, then show it on the page.
   *
   * :param args: The booking arguments, with expectedVersion.
   * :return: The booking receipt, or a refusal.
   */
  bookAppointment(args) {
    const checked = this.checkBooking(args);
    if (!checked.ok) {
      return checked;
    }
    this.bookingSeq += 1;
    const booking = {
      code: `KS-${String(this.bookingSeq).padStart(4, "0")}`,
      serviceId: args.serviceId,
      service: checked.service,
      doctorId: args.doctorId,
      doctor: checked.doctor,
      date: args.date,
      day: checked.day,
      time: args.time,
      fee: checked.fee,
      name: checked.name,
      phone: checked.phone,
      notes: checked.notes,
      status: "confirmed",
    };
    this.bookings.push(booking);
    this.version += 1;
    this.latestBooking = booking;
    this.draft = null;
    this.render();
    return {
      ok: true,
      booking: JSON.parse(JSON.stringify(booking)),
    };
  }

  /**
   * Check a cancellation without changing anything.
   *
   * :param code: The booking code.
   * :return: The booking, or a refusal.
   */
  checkCancel(code) {
    const wanted = String(code || "").trim().toUpperCase();
    for (const booking of this.bookings) {
      if (booking.code === wanted) {
        if (booking.status === "cancelled") {
          return App.refusal(`Booking ${wanted} is already cancelled.`, "code");
        }
        return {
          ok: true,
          booking: booking,
        };
      }
    }
    return App.refusal(`No booking has the code ${wanted}.`, "code");
  }

  /**
   * Cancel an appointment, then show it on the page.
   *
   * :param args: The booking code.
   * :return: The cancellation receipt, or a refusal.
   */
  cancelAppointment(args) {
    const checked = this.checkCancel(args.code);
    if (!checked.ok) {
      return checked;
    }
    checked.booking.status = "cancelled";
    this.version += 1;
    this.latestBooking = checked.booking;
    this.render();
    return {
      ok: true,
      booking: JSON.parse(JSON.stringify(checked.booking)),
    };
  }

  /**
   * Look up one of this tab's bookings by its code and the visitor's name.
   *
   * :param args: The booking code and name.
   * :return: The booking, or a refusal when nothing matches both.
   */
  getBooking(args) {
    const wanted = String(args.code || "").trim().toUpperCase();
    const name = String(args.name || "").trim().toLowerCase();
    for (const booking of this.bookings) {
      if (booking.code === wanted && booking.name.toLowerCase() === name) {
        return {
          ok: true,
          booking: JSON.parse(JSON.stringify(booking)),
        };
      }
    }
    return App.refusal("No booking matches that code and name.", "code");
  }

  /**
   * Fill the booking form with a draft, without booking anything. The slot is checked
   * again when the booking is made.
   *
   * :param args: The draft's service, doctor, date, time and visitor details.
   * :return: The draft, or a refusal.
   */
  saveBookingDraft(args) {
    const checked = this.checkDraft(args);
    if (!checked.ok) {
      return checked;
    }
    this.draft = {
      serviceId: args.serviceId,
      doctorId: args.doctorId,
      date: args.date,
      time: args.time,
      name: checked.name,
      phone: checked.phone,
      notes: checked.notes,
    };
    this.fillFormFromDraft();
    return {
      ok: true,
      draft: JSON.parse(JSON.stringify(this.draft)),
    };
  }

  /**
   * Check a draft's inputs: the same rules as a booking, except the slot being free
   * and the version, which the booking checks again.
   *
   * :param args: The draft arguments.
   * :return: The checked details, or a refusal.
   */
  checkDraft(args) {
    const service = App.findService(args.serviceId);
    if (service === null) {
      return App.refusal(`The clinic has no service with the id "${args.serviceId}".`, "serviceId");
    }
    const doctor = App.findDoctor(args.doctorId);
    if (doctor === null) {
      return App.refusal(`The clinic has no doctor with the id "${args.doctorId}".`, "doctorId");
    }
    if (!service.specialties.includes(doctor.specialty)) {
      return App.refusal(`${doctor.name} is a ${doctor.specialty} doctor and does not offer ${service.name}.`, "doctorId");
    }
    const date = App.parseDate(args.date);
    if (date === null) {
      return App.refusal("Give the date as YYYY-MM-DD, such as 2026-12-07.", "date");
    }
    const today = App.dateString(App.now());
    const last = App.dateString(App.addDays(App.now(), App.BOOKABLE_DAYS - 1));
    if (args.date < today) {
      return App.refusal("That date is in the past. Pick today or a later date.", "date");
    }
    if (args.date > last) {
      return App.refusal(`Bookings open only until ${last}. Pick an earlier date.`, "date");
    }
    if (!App.TIME.test(args.time || "")) {
      return App.refusal("Give the time as HH:MM, such as 09:30.", "time");
    }
    const slots = this.slotsFor(args.doctorId, args.date);
    if (slots === null) {
      return App.refusal(`${doctor.name} does not work on ${App.dayName(args.date)}.`, "date");
    }
    if (slots.find((entry) => entry.time === args.time) === undefined) {
      return App.refusal(`${doctor.name} has no ${args.time} slot on ${App.dayName(args.date)}.`, "time");
    }
    const name = String(args.name || "").trim();
    if (name === "") {
      return App.refusal("Give your name for the booking.", "name");
    }
    const phone = String(args.phone || "").trim();
    if (phone !== "" && !App.PHONE.test(phone)) {
      return App.refusal("Give a phone number with digits, spaces and + ( ) - only.", "phone");
    }
    const notes = String(args.notes || "").trim();
    return {
      ok: true,
      name: name,
      phone: phone,
      notes: notes,
    };
  }

  /**
   * Build the service and doctor options of the booking form.
   */
  buildSelectOptions() {
    const serviceOptions = [];
    for (const item of App.SERVICES) {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = `${item.name} — ${App.money(item.fee)}`;
      serviceOptions.push(option);
    }
    this.serviceSelect.replaceChildren(...serviceOptions);
    const doctorOptions = [];
    for (const item of App.DOCTORS) {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = `${item.name} (${item.specialty})`;
      doctorOptions.push(option);
    }
    this.doctorSelect.replaceChildren(...doctorOptions);
    const today = App.dateString(App.now());
    this.dateInput.min = today;
    this.dateInput.max = App.dateString(App.addDays(App.now(), App.BOOKABLE_DAYS - 1));
    this.dateInput.value = today;
    this.renderTimeOptions();
  }

  /**
   * Rebuild the time options for the chosen doctor and date, marking taken slots.
   */
  renderTimeOptions() {
    const options = [];
    const slots = this.slotsFor(this.doctorSelect.value, this.dateInput.value);
    if (slots === null || slots.length === 0) {
      const option = document.createElement("option");
      option.value = "";
      option.textContent = "No slots on this day — pick another date";
      options.push(option);
    } else {
      for (const slot of slots) {
        const option = document.createElement("option");
        option.value = slot.time;
        option.textContent = slot.available ? slot.time : `${slot.time} (booked)`;
        option.disabled = !slot.available;
        options.push(option);
      }
    }
    this.timeSelect.replaceChildren(...options);
  }

  /**
   * Re-render the page: the services, doctors, bookings and time options.
   */
  render() {
    const serviceCards = [];
    for (const item of App.servicesState()) {
      const card = App.element("li");
      card.append(
        App.element("h3", item.name),
        App.element("p", item.description),
        App.element("p", `${item.durationMin} minutes`, "price"),
        App.element("p", item.fee, "price"),
      );
      serviceCards.push(card);
    }
    this.servicesList.replaceChildren(...serviceCards);
    const doctorCards = [];
    for (const item of App.doctorsState()) {
      const card = App.element("li");
      card.append(App.element("h3", `${item.name} — ${item.specialty}`));
      for (const session of item.sessions) {
        card.append(App.element("p", `${session.days.join(", ")}: ${session.hours}`));
      }
      doctorCards.push(card);
    }
    this.doctorsList.replaceChildren(...doctorCards);
    const bookingCards = [];
    if (this.bookings.length === 0) {
      bookingCards.push(App.element("li", "No bookings yet in this tab."));
    } else {
      for (const booking of this.bookings) {
        const card = App.element("li");
        card.append(
          App.element("h3", `${booking.code} — ${booking.service}`),
          App.element("p", `${booking.doctor} — ${booking.day} at ${booking.time}`),
          App.element("p", `Booked for ${booking.name} — ${booking.status}`),
        );
        bookingCards.push(card);
      }
    }
    this.bookingsList.replaceChildren(...bookingCards);
    this.renderTimeOptions();
  }

  /**
   * Fill the booking form from the draft, without moving focus.
   */
  fillFormFromDraft() {
    if (this.draft === null) {
      return;
    }
    this.serviceSelect.value = this.draft.serviceId;
    this.doctorSelect.value = this.draft.doctorId;
    this.dateInput.value = this.draft.date;
    this.renderTimeOptions();
    this.timeSelect.value = this.draft.time;
    this.nameInput.value = this.draft.name;
    this.phoneInput.value = this.draft.phone;
    this.notesInput.value = this.draft.notes;
  }

  /**
   * Clear the booking form's visitor fields, without moving focus.
   */
  clearForm() {
    this.nameInput.value = "";
    this.phoneInput.value = "";
    this.notesInput.value = "";
  }

  /**
   * Rebuild the time options when the service, doctor or date changes.
   */
  onScheduleChange() {
    this.bookingMessage.textContent = "";
    this.renderTimeOptions();
  }

  /**
   * Run the page's own booking: book with the version the page last showed.
   *
   * :param event: The form submit event.
   */
  onBookingSubmit(event) {
    event.preventDefault();
    const result = this.bookAppointment({
      serviceId: this.serviceSelect.value,
      doctorId: this.doctorSelect.value,
      date: this.dateInput.value,
      time: this.timeSelect.value,
      name: this.nameInput.value,
      phone: this.phoneInput.value,
      notes: this.notesInput.value,
      expectedVersion: this.version,
    });
    if (!result.ok) {
      this.bookingMessage.textContent = result.reason;
      this.focusField(result.field);
      return;
    }
    this.bookingMessage.textContent = "";
    this.showBookingResult(result.booking, "Booked.");
    this.clearForm();
  }

  /**
   * Run the page's own cancellation.
   *
   * :param event: The form submit event.
   */
  onCancelSubmit(event) {
    event.preventDefault();
    const result = this.cancelAppointment({ code: this.cancelCode.value });
    if (!result.ok) {
      this.cancelMessage.textContent = result.reason;
      this.cancelCode.focus();
      return;
    }
    this.cancelMessage.textContent = "";
    this.showBookingResult(result.booking, "Cancelled.");
    this.cancelCode.value = "";
  }

  /**
   * Show a booking receipt in the result panel.
   *
   * :param booking: The booking.
   * :param heading: The first line, such as "Booked.".
   */
  showBookingResult(booking, heading) {
    const lines = [
      App.element("p", `${heading} Your code is ${booking.code}.`),
      App.element("p", `${booking.service} with ${booking.doctor}`),
      App.element("p", `${booking.day} at ${booking.time} — ${booking.fee}`),
      App.element("p", `Booked for ${booking.name} — ${booking.status}`),
    ];
    // After a booking, point the visitor at the second partner call: the assistant
    // can ask the pharmacy whether a medicine they name is in stock for pickup
    // after the visit. A cancellation gets no such tip.
    if (heading === "Booked.") {
      lines.push(App.element("p", "Tip: ask the assistant to check a medicine at Apotek Sehat for pickup after your visit."));
    }
    this.bookingResult.replaceChildren(...lines);
    this.bookingResult.hidden = false;
  }

  /**
   * Move focus to the field a refusal names.
   *
   * :param field: The field name from the refusal.
   */
  focusField(field) {
    const fields = {
      serviceId: this.serviceSelect,
      doctorId: this.doctorSelect,
      date: this.dateInput,
      time: this.timeSelect,
      name: this.nameInput,
      phone: this.phoneInput,
      notes: this.notesInput,
    };
    const target = fields[field];
    if (target) {
      target.focus();
    }
  }
}

// Only build the page when its elements exist: the action bridge imports this
// file for the services and its helpers, in a frame that has none of the page's elements.
if (typeof document !== "undefined" && document.querySelector("#services-list")) {
  App.page = new App();
}
