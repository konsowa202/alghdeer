import { NextResponse } from "next/server";
import { getStaffContext, type StaffContext } from "@/lib/staff-session";
import {
  deleteBooking,
  getBooking,
  sanitizeBookingFields,
  setBookingDraft,
  updateBookingDetails,
  updateBookingStatus,
  type UpdateBookingInput,
} from "@/lib/bookings-store";
import { isBookingQrActive, type BookingRecord, type BookingStatus } from "@/lib/bookings-types";
import { listInvoices, updateInvoice } from "@/lib/invoices-store";
import { normalizePhone } from "@/lib/customers";
import { cleanBreakdown, guestTotal } from "@/lib/guests";
import { isSameOriginRequest } from "@/lib/request-guard";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { runAfterResponse } from "@/lib/after-response";
import { syncEventBookingById } from "@/lib/google-sheets-sync";
import { sendWhatsAppTicket } from "@/lib/whatsapp-ticket";

function requestOrigin(req: Request): string {
  const configured = process.env.SITE_URL?.trim().replace(/\/$/, "");
  if (configured) return configured;
  try {
    return new URL(req.url).origin;
  } catch {
    return "https://www.alghder.com";
  }
}

function maybeSendWhatsAppOnActivation(
  req: Request,
  previous: BookingRecord | null,
  updated: BookingRecord,
  staffAccessToken: string
) {
  const wasActive = previous ? isBookingQrActive(previous.status) : false;
  const nowActive = isBookingQrActive(updated.status);
  if (!wasActive && nowActive && !updated.whatsappSentAt) {
    runAfterResponse(
      sendWhatsAppTicket(
        {
          id: updated.id,
          name: updated.name,
          phone: updated.phone,
          company: updated.company,
          preferredAt: updated.preferredAt,
          whatsappSentAt: updated.whatsappSentAt,
        },
        {
          origin: requestOrigin(req),
          staffAccessToken,
        }
      )
    );
  }
}

const STATUSES: BookingStatus[] = [
  "pending",
  "confirmed",
  "deposit",
  "completed",
  "cancelled",
];

async function guardStaff(
  req: Request
): Promise<{ response: NextResponse } | { staff: StaffContext }> {
  const staff = await getStaffContext();
  if (!staff) {
    return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (!isSameOriginRequest(req)) {
    return { response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  const rl = rateLimit(`bookings:mutate:${clientIp(req)}`, 120, 10 * 60 * 1000);
  if (!rl.ok) {
    return {
      response: NextResponse.json(
        { error: "طلبات كثيرة. حاول بعد قليل." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      ),
    };
  }
  return { staff };
}

export async function PATCH(
  req: Request,
  context: { params: { id: string } | Promise<{ id: string }> }
) {
  const guard = await guardStaff(req);
  if ("response" in guard) return guard.response;
  const { id } = await Promise.resolve(context.params);

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (typeof body.draft === "boolean") {
    const updated = await setBookingDraft(id, body.draft, guard.staff.accessToken);
    if (!updated) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, booking: updated });
  }

  const hasDetailEdit =
    body.name !== undefined ||
    body.phone !== undefined ||
    body.email !== undefined ||
    body.company !== undefined ||
    body.groupSize !== undefined ||
    body.guestBreakdown !== undefined ||
    body.preferredAt !== undefined ||
    body.notes !== undefined;

  if (hasDetailEdit) {
    const clean = sanitizeBookingFields(body);
    const patch: UpdateBookingInput = {};

    if (body.name !== undefined) {
      if (clean.name.length < 2) {
        return NextResponse.json({ error: "يرجى إدخال اسم العميل." }, { status: 400 });
      }
      patch.name = clean.name;
    }
    if (body.phone !== undefined) patch.phone = clean.phone;
    if (body.email !== undefined) patch.email = clean.email;
    if (body.company !== undefined) patch.company = clean.company;
    if (body.notes !== undefined) patch.notes = clean.notes;

    if (body.preferredAt !== undefined) {
      if (!clean.preferredAtRaw || !Number.isFinite(Date.parse(clean.preferredAtRaw))) {
        return NextResponse.json({ error: "تاريخ ووقت المناسبة غير صالح." }, { status: 400 });
      }
      patch.preferredAt = new Date(clean.preferredAtRaw).toISOString();
    }

    if (body.guestBreakdown !== undefined) {
      const breakdown = cleanBreakdown(body.guestBreakdown);
      if (!breakdown || guestTotal(breakdown) < 1) {
        return NextResponse.json(
          { error: "أدخل عدد الضيوف (1 شخص على الأقل)." },
          { status: 400 }
        );
      }
      patch.guestBreakdown = breakdown;
      patch.groupSize = guestTotal(breakdown);
    } else if (body.groupSize !== undefined) {
      const raw = Number(body.groupSize);
      if (!Number.isFinite(raw) || raw < 1 || raw > 5000) {
        return NextResponse.json(
          { error: "عدد الضيوف يجب أن يكون بين 1 و 5000." },
          { status: 400 }
        );
      }
      patch.groupSize = Math.floor(raw);
    }

    if (body.status !== undefined) {
      const status = String(body.status) as BookingStatus;
      if (!STATUSES.includes(status)) {
        return NextResponse.json({ error: "Invalid status" }, { status: 400 });
      }
      patch.status = status;
    }

    const previous = patch.status ? await getBooking(id, guard.staff.accessToken) : null;
    const updated = await updateBookingDetails(id, patch, guard.staff.accessToken);
    if (!updated) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    let syncedInvoiceCount = 0;
    if (body.syncLinkedInvoices === true) {
      try {
        const invoices = await listInvoices(guard.staff.accessToken);
        const bookingPhone = normalizePhone(updated.phone);
        const targetInvoices = invoices.filter((inv) => {
          if (inv.status === "issued") return false;
          if (inv.bookingId && inv.bookingId === updated.id) return true;
          if (bookingPhone && normalizePhone(inv.customerPhone) === bookingPhone) return true;
          return false;
        });

        for (const inv of targetInvoices) {
          await updateInvoice(
            inv.id,
            {
              bookingId: inv.bookingId ?? updated.id,
              customerName: updated.name,
              customerPhone: updated.phone === "—" ? inv.customerPhone : updated.phone,
              customerEmail: updated.email || inv.customerEmail,
              company: updated.company === "—" ? inv.company : updated.company,
              eventAt: updated.preferredAt || inv.eventAt,
              guestCount: updated.groupSize,
              guestBreakdown: updated.guestBreakdown ?? {
                adults: updated.groupSize,
                children: 0,
                extras: 0,
              },
              status: inv.status,
              items: inv.items,
              discount: inv.discount,
              commissionType: inv.commissionType,
              commissionValue: inv.commissionValue,
              showCommission: inv.showCommission,
              taxRate: inv.taxRate,
              notes: inv.notes,
            },
            guard.staff.accessToken
          );
          syncedInvoiceCount += 1;
        }
      } catch (err) {
        console.warn("[bookings/patch] Failed to sync linked invoices:", err);
      }
    }

    if (updated.id.startsWith("EVT-")) {
      runAfterResponse(syncEventBookingById(updated.id, guard.staff.accessToken));
    }
    if (patch.status) {
      maybeSendWhatsAppOnActivation(req, previous, updated, guard.staff.accessToken);
    }

    return NextResponse.json({ ok: true, booking: updated, syncedInvoiceCount });
  }

  const status = body.status as BookingStatus | undefined;
  if (!status || !STATUSES.includes(status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  const previous = await getBooking(id, guard.staff.accessToken);
  const updated = await updateBookingStatus(id, status, guard.staff.accessToken);
  if (!updated) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (updated.id.startsWith("EVT-")) {
    runAfterResponse(syncEventBookingById(updated.id, guard.staff.accessToken));
  }
  maybeSendWhatsAppOnActivation(req, previous, updated, guard.staff.accessToken);
  return NextResponse.json({ ok: true, booking: updated });
}

export async function DELETE(
  req: Request,
  context: { params: { id: string } | Promise<{ id: string }> }
) {
  const guard = await guardStaff(req);
  if ("response" in guard) return guard.response;
  const { id } = await Promise.resolve(context.params);

  const ok = await deleteBooking(id, guard.staff.accessToken);
  if (!ok) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
