import { createFileRoute } from "@tanstack/react-router";
import { SalesWorkspace } from "@/components/sales-workspace";

export const Route = createFileRoute("/_authenticated/charts")({
  head: () => ({ meta: [
    { title: "Sales Charts — AndaFlow" },
    { name: "description", content: "Compare product throughput, constraint time consumed and customer purchases from invoice sales." },
    { property: "og:title", content: "Sales Charts — AndaFlow" },
    { property: "og:description", content: "Product and customer bubbles with sales-weighted throughput and profit velocity." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: () => <SalesWorkspace charts />,
});