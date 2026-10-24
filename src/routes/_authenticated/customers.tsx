import { createFileRoute } from "@tanstack/react-router";
import { SalesWorkspace } from "@/components/sales-workspace";
import { CustomerReports } from "@/components/customer-reports";

export const Route = createFileRoute("/_authenticated/customers")({
  head: () => ({ meta: [{ title: "Customers & Sales — AndaFlow" }, { name: "description", content: "Capture customers and invoices; generate top-customer, profit velocity, Pareto and TOPO reports." }, { property: "og:title", content: "Customers & Sales — AndaFlow" }, { property: "og:description", content: "Capture customers and invoices; generate top-customer, profit velocity, Pareto and TOPO reports." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: Customers,
});

function Customers() {
  return <div className="space-y-6"><SalesWorkspace /><CustomerReports /></div>;
}
