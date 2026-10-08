import { createFileRoute } from "@tanstack/react-router";
import { SalesWorkspace } from "@/components/sales-workspace";

export const Route = createFileRoute("/_authenticated/customers")({
  head: () => ({ meta: [{ title: "Customers & Sales — AndaFlow" }, { name: "description", content: "Upload invoices and review customers, destinations and product sales." }, { property: "og:title", content: "Customers & Sales — AndaFlow" }, { property: "og:description", content: "Review invoice details, customers, destinations and product sales." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: SalesWorkspace,
});

