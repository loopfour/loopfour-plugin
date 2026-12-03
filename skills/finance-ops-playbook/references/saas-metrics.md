# SaaS metrics and scenarios

Definitions used by the `saas-metrics-snapshot` and `scenario-forecast` templates. Write the company's chosen definitions into the dashboard description, so readers know exactly what each number means. Companies differ (for example, on whether usage revenue counts in MRR); pick a definition and keep it consistent.

## Recurring revenue

- **MRR (monthly recurring revenue):** the normalized monthly value of all active recurring subscriptions at the end of the month. Annual plans count as price ÷ 12. Exclude one-time fees (setup, implementation, services) and taxes. Apply discounts. Exclude trials until they convert.
- **ARR:** MRR × 12.
- **Usage or metered revenue:** report it separately (a trailing-3-month average is common). Don't mix it into contracted MRR unless the company states that it does.
- **Currency:** convert to the reporting currency at a fixed rate per period. Report FX movement as its own line so it isn't mistaken for growth.

## MRR movements (the bridge)

For each customer, compare MRR at the end of this month with the end of last month:

| Movement | Rule |
|---|---|
| New | 0 last month (and never before), > 0 this month |
| Expansion | > 0 both months, and higher this month |
| Contraction | > 0 both months, and lower this month |
| Churn | > 0 last month, 0 this month |
| Reactivation | 0 last month, > 0 this month, and > 0 at some earlier time |

Check: opening MRR + new + expansion + reactivation − contraction − churn = closing MRR. The template fails the run if the bridge doesn't balance.

## Retention and efficiency

- **Gross revenue retention (GRR):** (opening MRR − contraction − churn) ÷ opening MRR, for the cohort of customers active 12 months ago. Capped at 100%.
- **Net revenue retention (NRR):** (opening MRR + expansion − contraction − churn) ÷ opening MRR, for the same cohort.
- **Logo churn rate:** customers lost in the period ÷ customers at the start.
- **ARPA:** MRR ÷ active customers.
- **Customer lifetime value (LTV):** ARPA × gross margin % ÷ monthly revenue churn rate.
- **CAC payback (months):** sales and marketing spend ÷ (new MRR × gross margin %).
- **Burn multiple:** net burn ÷ net new ARR.
- **Rule of 40:** revenue growth % + EBITDA (or free cash flow) margin %.
- **DSO:** AR ÷ revenue for the period × the number of days in the period.

## Tie-outs

- Subscription revenue recognized in the month should be close to the average of opening and closing MRR. Explain any gap above about 2%; common causes are mid-month starts, credits and usage.
- The customer count in metrics should equal the active-subscription count in the billing system.

## Scenarios

The `scenario-forecast` template projects 12 months from the latest actuals under three cases. Assumptions live in the `scenario_assumptions` table, one row per scenario, so finance can change them without editing the workflow.

| Assumption | Base | Upside | Downside |
|---|---|---|---|
| New MRR per month (% of opening MRR) | from trailing 3 months | base × 1.25 | base × 0.6 |
| Expansion (% of opening MRR per month) | trailing 3 months | base × 1.2 | base × 0.7 |
| Gross churn + contraction (% per month) | trailing 3 months | base × 0.8 | base × 1.5 |
| Collections (% of billings collected in the month) | trailing 3 months | +5 points | −10 points |
| Operating expenses growth (% per month) | plan | plan | plan |

Outputs per scenario and month (in `scenario_outputs`): MRR, ARR, revenue, cash collected, operating expenses, net burn, ending cash and runway in months. The dashboard compares the three lines and highlights the first month where cash falls below the minimum balance.

Label scenario outputs as estimates, show the assumptions beside the chart, and record who changed an assumption and when.
