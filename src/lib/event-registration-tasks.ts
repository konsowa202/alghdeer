import { runAfterResponse } from "./after-response";
import { isBookingQrActive } from "./bookings-types";
import type { EventCampaign, EventRegistrationRecord } from "./events-types";
import { syncEventRegistrationToSheet } from "./google-sheets-sync";
import { notifyNewBooking } from "./notify";
import { sendWhatsAppTicket } from "./whatsapp-ticket";

/** Notifies the team, syncs the sheet and sends the WhatsApp ticket once a registration is final. */
export function runEventRegistrationTasks(
  req: Request,
  event: EventCampaign,
  registration: EventRegistrationRecord
) {
  const paid = registration.payment?.status === "paid" ? registration.payment : undefined;
  const paidNote = paid
    ? `مدفوع ${paid.amount} ر.س (${[paid.method, paid.card && `**** ${paid.card}`].filter(Boolean).join(" ")})، رقم التفويض: ${paid.authCode ?? "—"}، المرجع: ${paid.reference ?? "—"}`
    : "";
  const bgTasks: Promise<unknown>[] = [
    notifyNewBooking({
      id: registration.id,
      name: registration.name,
      phone: registration.phone,
      email: registration.email,
      company: `فعالية: ${event.titleAr}`,
      groupSize: registration.groupSize,
      notes: [registration.notes, paidNote].filter(Boolean).join(" | "),
      preferredAt: registration.eventDate,
      status: registration.status,
      source: "website",
      createdAt: registration.createdAt,
      history: [{ status: registration.status, at: registration.createdAt }],
      checkedInCount: 0,
      checkIns: [],
    }),
    syncEventRegistrationToSheet(event, registration),
  ];

  if (isBookingQrActive(registration.status)) {
    const origin = process.env.SITE_URL?.trim().replace(/\/$/, "") || new URL(req.url).origin;
    bgTasks.push(
      sendWhatsAppTicket(
        {
          id: registration.id,
          name: registration.name,
          phone: registration.phone,
          eventTitle: event.titleAr,
          preferredAt: registration.eventDate,
        },
        { origin }
      )
    );
  }

  runAfterResponse(Promise.allSettled(bgTasks));
}
