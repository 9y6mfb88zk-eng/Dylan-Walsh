"use client";

import { useId, useState } from "react";
import { PropertyArt } from "@/components/brand/property-art";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useActions } from "@/lib/demo-context";
import { fromDateInput, isoDate } from "@/lib/format";
import { PROPERTY_TYPES, TENANCY_STATUSES, type Property, type PropertyType, type TenancyStatus } from "@/lib/types";

export function PropertyFormModal({ property, onClose, onSaved }: { property?: Property; onClose: () => void; onSaved?: (id: string) => void }) {
  const actions = useActions();
  const formId = useId();
  const [tried, setTried] = useState(false);
  const [f, setF] = useState({
    address: property?.address ?? "",
    city: property?.city ?? "",
    postcode: property?.postcode ?? "",
    type: property?.type ?? ("Terraced house" as PropertyType),
    bedrooms: String(property?.bedrooms ?? 2),
    bathrooms: String(property?.bathrooms ?? 1),
    rent: property ? String(property.rent) : "",
    tenancy: property?.tenancy ?? ("Vacant" as TenancyStatus),
    tenantName: property?.tenantName ?? "",
    tenantEmail: property?.tenantEmail ?? "",
    tenantPhone: property?.tenantPhone ?? "",
    tenancyStart: property?.tenancyStart ? isoDate(property.tenancyStart) : "",
    tenancyEnd: property?.tenancyEnd ? isoDate(property.tenancyEnd) : "",
    boiler: property?.boilerServiceDue ? isoDate(property.boilerServiceDue) : "",
  });
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const occupied = f.tenancy !== "Vacant";
  const wholeNumber = (v: string, max: number) => /^\d+$/.test(v) && Number(v) <= max;

  const errors: Record<string, string | undefined> = {
    address: f.address.trim() ? undefined : "Enter the street address",
    city: f.city.trim() ? undefined : "Enter the town or city",
    postcode: f.postcode.trim() ? undefined : "Enter the postcode",
    bedrooms: wholeNumber(f.bedrooms, 20) ? undefined : "Enter a number from 0 to 20",
    bathrooms: wholeNumber(f.bathrooms, 20) ? undefined : "Enter a number from 0 to 20",
    rent: Number(f.rent) > 0 ? undefined : "Enter the monthly rent",
    tenantName: !occupied || f.tenantName.trim() ? undefined : "Enter the tenant's name",
  };
  const show = (k: string) => (tried ? errors[k] : undefined);

  return (
    <Modal
      title={property ? "Edit property" : "Add a property"}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form={formId} variant="primary">
            {property ? "Save changes" : "Add property"}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        className="grid grid-cols-2 gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (Object.values(errors).some(Boolean)) return;
          const sameTenant = occupied && f.tenantName.trim() === property?.tenantName;
          const id = actions.saveProperty(
            {
              ...property,
              address: f.address.trim(),
              city: f.city.trim(),
              postcode: f.postcode.trim().toUpperCase(),
              type: f.type,
              bedrooms: Number(f.bedrooms),
              bathrooms: Number(f.bathrooms),
              rent: Number(f.rent),
              tenancy: f.tenancy,
              tenantName: occupied ? f.tenantName.trim() : undefined,
              tenantEmail: occupied ? f.tenantEmail.trim() || undefined : undefined,
              tenantPhone: occupied ? f.tenantPhone.trim() || undefined : undefined,
              occupants: sameTenant ? property?.occupants : undefined,
              deposit: sameTenant ? property?.deposit : undefined,
              tenancyStart: occupied && f.tenancyStart ? fromDateInput(f.tenancyStart) : undefined,
              tenancyEnd: f.tenancy === "Notice given" && f.tenancyEnd ? fromDateInput(f.tenancyEnd) : undefined,
              boilerServiceDue: f.boiler ? fromDateInput(f.boiler) : undefined,
            },
            property?.id,
          );
          onClose();
          onSaved?.(id);
        }}
      >
        <PropertyArt type={f.type} seed={property?.id ?? "new"} className="col-span-2 h-28 w-full rounded-md" />
        <Field label="Street address" error={show("address")} className="col-span-2">
          {(p) => <Input {...p} value={f.address} placeholder="12 Orchard Lane" autoComplete="off" onChange={(e) => set({ address: e.target.value })} />}
        </Field>
        <Field label="Town or city" error={show("city")}>
          {(p) => <Input {...p} value={f.city} autoComplete="off" onChange={(e) => set({ city: e.target.value })} />}
        </Field>
        <Field label="Postcode" error={show("postcode")}>
          {(p) => <Input {...p} value={f.postcode} autoComplete="off" onChange={(e) => set({ postcode: e.target.value })} />}
        </Field>
        <Field label="Property type">
          {(p) => (
            <Select {...p} value={f.type} onChange={(e) => set({ type: e.target.value as PropertyType })}>
              {PROPERTY_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Monthly rent (£)" error={show("rent")}>
          {(p) => <Input {...p} inputMode="numeric" value={f.rent} placeholder="950" onChange={(e) => set({ rent: e.target.value })} />}
        </Field>
        <Field label="Bedrooms" error={show("bedrooms")}>
          {(p) => <Input {...p} type="number" min={0} max={20} value={f.bedrooms} onChange={(e) => set({ bedrooms: e.target.value })} />}
        </Field>
        <Field label="Bathrooms" error={show("bathrooms")}>
          {(p) => <Input {...p} type="number" min={0} max={20} value={f.bathrooms} onChange={(e) => set({ bathrooms: e.target.value })} />}
        </Field>
        <Field label="Tenant status" className="col-span-2 sm:col-span-1">
          {(p) => (
            <Select {...p} value={f.tenancy} onChange={(e) => set({ tenancy: e.target.value as TenancyStatus })}>
              {TENANCY_STATUSES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          )}
        </Field>
        {occupied ? (
          <>
            <Field label="Tenant name" error={show("tenantName")} className="col-span-2 sm:col-span-1">
              {(p) => <Input {...p} value={f.tenantName} autoComplete="off" onChange={(e) => set({ tenantName: e.target.value })} />}
            </Field>
            <Field label="Tenant email" optional className="col-span-2 sm:col-span-1">
              {(p) => <Input {...p} type="email" value={f.tenantEmail} autoComplete="off" onChange={(e) => set({ tenantEmail: e.target.value })} />}
            </Field>
            <Field label="Tenant phone" optional className="col-span-2 sm:col-span-1">
              {(p) => <Input {...p} type="tel" value={f.tenantPhone} autoComplete="off" onChange={(e) => set({ tenantPhone: e.target.value })} />}
            </Field>
            <Field label="Tenancy started" optional className="col-span-2 sm:col-span-1">
              {(p) => <Input {...p} type="date" value={f.tenancyStart} onChange={(e) => set({ tenancyStart: e.target.value })} />}
            </Field>
            {f.tenancy === "Notice given" ? (
              <Field label="Moving out" optional className="col-span-2 sm:col-span-1">
                {(p) => <Input {...p} type="date" value={f.tenancyEnd} onChange={(e) => set({ tenancyEnd: e.target.value })} />}
              </Field>
            ) : null}
          </>
        ) : null}
        <Field label="Boiler service due" optional className="col-span-2 sm:col-span-1">
          {(p) => <Input {...p} type="date" value={f.boiler} onChange={(e) => set({ boiler: e.target.value })} />}
        </Field>
      </form>
    </Modal>
  );
}
