CREATE TABLE public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE DEFAULT public.current_company_id(),
  name text NOT NULL,
  city text,
  country text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, name)
);
CREATE TABLE public.invoice_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE DEFAULT public.current_company_id(),
  invoice_no text,
  invoice_date timestamptz NOT NULL,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  city text,
  country text,
  quantity numeric NOT NULL,
  unit_price numeric NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.invoice_lines(company_id, invoice_date);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customers, public.invoice_lines TO authenticated;
GRANT ALL ON public.customers, public.invoice_lines TO service_role;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_lines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read own company customers" ON public.customers FOR SELECT TO authenticated USING (company_id = public.current_company_id());
CREATE POLICY "write own company customers" ON public.customers FOR INSERT TO authenticated WITH CHECK (company_id = public.current_company_id() AND public.can_write());
CREATE POLICY "update own company customers" ON public.customers FOR UPDATE TO authenticated USING (company_id = public.current_company_id() AND public.can_write()) WITH CHECK (company_id = public.current_company_id());
CREATE POLICY "delete own company customers" ON public.customers FOR DELETE TO authenticated USING (company_id = public.current_company_id() AND public.can_write());
CREATE POLICY "read own company invoices" ON public.invoice_lines FOR SELECT TO authenticated USING (company_id = public.current_company_id());
CREATE POLICY "write own company invoices" ON public.invoice_lines FOR INSERT TO authenticated WITH CHECK (company_id = public.current_company_id() AND public.can_write());
CREATE POLICY "update own company invoices" ON public.invoice_lines FOR UPDATE TO authenticated USING (company_id = public.current_company_id() AND public.can_write()) WITH CHECK (company_id = public.current_company_id());
CREATE POLICY "delete own company invoices" ON public.invoice_lines FOR DELETE TO authenticated USING (company_id = public.current_company_id() AND public.can_write());
CREATE TRIGGER customers_touch BEFORE UPDATE ON public.customers FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER invoice_lines_touch BEFORE UPDATE ON public.invoice_lines FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();