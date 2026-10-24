import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

export interface Field {
  name: string;
  label: string;
  type?: "text" | "number" | "select" | "bool";
  options?: { value: string; label: string }[];
  hint?: string;
  step?: number; // wizard step index (0-based)
}

/** Popup form / multi-step wizard. Fields with `step` are grouped into wizard steps named by `steps`. */
export function FormDialog<S extends z.ZodTypeAny>({ trigger, title, description, schema, fields, defaults, steps, onSubmit, extra }: {
  trigger: ReactNode; title: string; description?: string; schema: S; fields: Field[]; extra?: ReactNode;
  defaults: z.input<S>; steps?: string[]; onSubmit: (v: z.output<S>) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const form = useForm({ resolver: zodResolver(schema), defaultValues: defaults as never });
  const total = steps?.length ?? 1;
  const visible = fields.filter((f) => (f.step ?? 0) === step);
  const last = step === total - 1;

  async function next() {
    const ok = await form.trigger(visible.map((f) => f.name) as never);
    if (ok) setStep((s) => s + 1);
  }
  const submit = form.handleSubmit(async (v) => {
    try { await onSubmit(v as z.output<S>); toast.success(`${title} saved`); setOpen(false); setStep(0); form.reset(defaults as never); }
    catch (e) { toast.error((e as Error).message); }
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setStep(0); form.reset(defaults as never); } }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {(description || steps) && <DialogDescription>{steps ? `Step ${step + 1} of ${total} · ${steps[step]}` : description}</DialogDescription>}
        </DialogHeader>
        {steps && <div className="flex gap-1" aria-hidden>{steps.map((s, i) => <div key={s} className={`h-1 flex-1 rounded ${i <= step ? "bg-primary" : "bg-muted"}`} />)}</div>}
        <form onSubmit={(e) => { e.preventDefault(); if (last) submit(); else next(); }} className="space-y-3">
          {visible.map((f) => {
            const err = (form.formState.errors as Record<string, { message?: string }>)[f.name]?.message;
            const id = `f-${f.name}`;
            return (
              <div key={f.name} className="space-y-1">
                <Label htmlFor={id}>{f.label}</Label>
                {f.type === "select" ? (
                  <Select value={String(form.watch(f.name as never) ?? "")} onValueChange={(v) => form.setValue(f.name as never, v as never, { shouldValidate: true })}>
                    <SelectTrigger id={id}><SelectValue placeholder="Choose…" /></SelectTrigger>
                    <SelectContent>{f.options?.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                  </Select>
                ) : f.type === "bool" ? (
                  <div><Switch id={id} checked={!!form.watch(f.name as never)} onCheckedChange={(v) => form.setValue(f.name as never, v as never)} /></div>
                ) : (
                  <Input id={id} type={f.type === "number" ? "number" : "text"} step="any" {...form.register(f.name as never, f.type === "number" ? { valueAsNumber: true } : {})} />
                )}
                {f.hint && <p className="text-xs text-muted-foreground">{f.hint}</p>}
                {err && <p className="text-xs text-destructive">{err}</p>}
              </div>);
          })}
          {extra}
          <DialogFooter className="gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            {step > 0 && <Button type="button" variant="outline" onClick={() => setStep(step - 1)}>Back</Button>}
            <Button type="submit" disabled={form.formState.isSubmitting}>{last ? "Save" : "Next"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
