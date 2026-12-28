"use client";

import React, { useRef, useState } from "react";
import Image from "next/image";
import { X } from "lucide-react";
import { EVENT_POSTERS, mediaSrc } from "@/lib/event-sections";
import { useL } from "../kit";

/** Event ads shown whole, side by side (a swipe row on phones). Tapping one opens it full size. */
export default function Posters({ media, title }: { media: string[]; title: string }) {
  const { ar, L } = useL();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState("");
  const alt = (key: string) => {
    const p = EVENT_POSTERS.find((x) => x.key === key);
    return (ar ? p?.altAr : p?.altEn) ?? title;
  };
  return (
    <>
      <div className={`ev-posters-row ${media.length === 1 ? "is-one" : ""}`}>
        {media.map((key, i) => (
          <button
            key={key}
            type="button"
            className="ev-poster"
            onClick={() => {
              setOpen(key);
              dialog.current?.showModal();
            }}
          >
            <Image src={mediaSrc(key).thumb} alt={alt(key)} width={900} height={1600} quality={85} priority={i < 2} sizes="(min-width:1200px) 380px, (min-width:768px) 50vw, 80vw" />
          </button>
        ))}
      </div>
      <dialog ref={dialog} className="ev-lightbox" onClick={() => dialog.current?.close()} aria-label={L("الإعلان", "Poster")}>
        <button type="button" className="ev-lightbox-x" aria-label={L("إغلاق", "Close")}><X size={22} /></button>
        {open ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={mediaSrc(open).thumb} alt={alt(open)} />
        ) : null}
      </dialog>
    </>
  );
}
