<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Invoice bubbles and sales detail tables share the pure sales aggregator: average throughput per unit is quantity-weighted invoice throughput per unit, and average profit velocity is throughput divided by consumed constraint hours; invoice prices and scenario costs distinguish sales averages from scenario unit economics.
- The constraint-time bubble chart plots throughput per unit (price − material cost, quantity-weighted) on X and constraint time per unit in hours on Y; these axes are per-unit economics, so the time-unit selector does not apply to them — bubble size stays total constraint time consumed.
- Customers and Charts use a shared sales workspace with a separate chart renderer and pure bubble metrics, so invoice imports, filtering and linked detail values remain consistent across both views.
