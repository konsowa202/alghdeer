"use client";

import React from "react";
import { AtSign, Instagram, Mail, Phone, Sparkles, User } from "lucide-react";
import type { EventFieldConfig } from "@/lib/events-types";
import { useL } from "../kit";

function fieldIcon(field: EventFieldConfig) {
  switch (field.id) {
    case "full_name":
      return <User size={16} />;
    case "phone":
      return <Phone size={16} />;
    case "email":
      return <Mail size={16} />;
    case "instagram":
      return <Instagram size={16} />;
    case "tiktok":
      return <AtSign size={16} />;
    default:
      return <Sparkles size={15} />;
  }
}

/** The registration inputs configured for an event. */
export default function EventFields({
  fields: enabledFields,
  answers,
  setAnswers,
}: {
  fields: EventFieldConfig[];
  answers: Record<string, string>;
  setAnswers: React.Dispatch<React.SetStateAction<Record<string, string>>>;
}) {
  const { ar, L } = useL();
  return (
    <>
                        {enabledFields.map((field) => {
                          const label = ar ? field.labelAr : field.labelEn || field.labelAr;
                          const placeholder = ar
                            ? field.placeholderAr || field.labelAr
                            : field.placeholderEn || field.labelEn || field.labelAr;
                          const isFullWidth =
                            field.type === "textarea" ||
                            field.id === "instagram" ||
                            enabledFields.length % 2 === 1 && field.id === enabledFields[enabledFields.length - 1]?.id;
                          const isLtr =
                            field.type === "tel" ||
                            field.type === "email" ||
                            field.type === "url" ||
                            field.id === "tiktok" ||
                            field.id === "instagram";

                          return (
                            <div key={field.id} className={isFullWidth ? "sm:col-span-2" : ""}>
                              <label
                                htmlFor={`evt-f-${field.id}`}
                                className="mb-2 flex items-center gap-2 text-sm font-bold text-[#1F1812]"
                              >
                                <span className="text-[#8C6A1C]">{fieldIcon(field)}</span>
                                <span>{label}</span>
                                {field.required ? (
                                  <span className="text-[#B5382A]">*</span>
                                ) : (
                                  <span className="text-xs font-normal text-[#5C4A36]/75">
                                    {L("(اختياري)", "(optional)")}
                                  </span>
                                )}
                              </label>

                              {field.type === "textarea" ? (
                                <textarea
                                  id={`evt-f-${field.id}`}
                                  rows={3}
                                  required={field.required}
                                  value={answers[field.id] || ""}
                                  onChange={(e) =>
                                    setAnswers((prev) => ({ ...prev, [field.id]: e.target.value }))
                                  }
                                  placeholder={placeholder}
                                  className="w-full rounded-2xl border-[1.5px] border-[rgba(140,106,28,0.3)] bg-[#F4EAD2]/45 px-4 py-3 text-sm font-semibold text-[#1F1812] placeholder:text-[#5C4A36]/55 focus:border-[#B5382A] focus:bg-[#FBF5E6] focus:outline-none transition-colors"
                                />
                              ) : field.type === "select" && field.options?.length ? (
                                <select
                                  id={`evt-f-${field.id}`}
                                  required={field.required}
                                  value={answers[field.id] || ""}
                                  onChange={(e) =>
                                    setAnswers((prev) => ({ ...prev, [field.id]: e.target.value }))
                                  }
                                  className="w-full rounded-2xl border-[1.5px] border-[rgba(140,106,28,0.3)] bg-[#F4EAD2]/45 px-4 py-3.5 text-sm font-semibold text-[#1F1812] focus:border-[#B5382A] focus:bg-[#FBF5E6] focus:outline-none transition-colors"
                                >
                                  <option value="">{L("اختر...", "Select...")}</option>
                                  {field.options.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <input
                                  id={`evt-f-${field.id}`}
                                  type={field.type === "url" ? "text" : field.type}
                                  dir={isLtr ? "ltr" : undefined}
                                  required={field.required}
                                  value={answers[field.id] || ""}
                                  onChange={(e) =>
                                    setAnswers((prev) => ({ ...prev, [field.id]: e.target.value }))
                                  }
                                  placeholder={placeholder}
                                  className={`w-full rounded-2xl border-[1.5px] border-[rgba(140,106,28,0.3)] bg-[#F4EAD2]/45 px-4 py-3.5 text-sm font-semibold text-[#1F1812] placeholder:text-[#5C4A36]/55 focus:border-[#B5382A] focus:bg-[#FBF5E6] focus:outline-none transition-colors ${
                                    isLtr ? "text-left" : ""
                                  }`}
                                />
                              )}
                            </div>
                          );
                        })}
    </>
  );
}
