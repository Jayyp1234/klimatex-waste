"""Streamlit dashboards: Impact, Lender (2x2), Producer lots, Insights. Run: streamlit run dashboards/app.py
Reads the API (API_URL) and the synthetic pilot. Every synthetic number is labelled (FR-37)."""
import json
import os
import sys
from pathlib import Path
import httpx
import pandas as pd
import plotly.express as px
import streamlit as st

API = os.getenv("API_URL", "http://localhost:8000")
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))  # so `app` and `ml` import when Streamlit runs this file
st.set_page_config(page_title="KlimateX Waste", layout="wide")
st.title("KlimateX Waste")
st.caption("Pilot figures are SYNTHETIC and labelled as such. Prices and loan terms are illustrative.")

tab_impact, tab_lender, tab_lots, tab_insights = st.tabs(["Impact", "Lender", "Producer lots", "Insights"])

pilot_path = ROOT / "data" / "pilot_synthetic.csv"
pilot = pd.read_csv(pilot_path) if pilot_path.exists() else pd.DataFrame()

with tab_impact:
    if pilot.empty:
        st.info("Run `make seed` to generate the synthetic pilot.")
    else:
        weeks = pd.concat([pd.DataFrame(json.loads(w)).assign(pid=p) for p, w in zip(pilot.participant_id, pilot.weekly)])
        c1, c2, c3 = st.columns(3)
        c1.metric("Kg diverted (synthetic)", f"{weeks.kg.sum():,.0f}")
        c2.metric("kg CO2e avoided (synthetic)", f"{weeks.co2e_avoided_kg.fillna(0).sum():,.0f}")
        c3.metric("Households scored", len(pilot))
        st.plotly_chart(px.histogram(pilot, x="green_score", color="behaviour", nbins=20,
                                     title="Green Potential Score by behaviour (synthetic)"), use_container_width=True)

with tab_lender:
    st.subheader("Access to finance against green potential")
    from app.core.green import GREEN_HIGH, decide
    from ml.access_model import predict as access, profiles
    if pilot.empty:
        st.info("Run `make seed` to generate the synthetic pilot.")
    elif not (access.available() and profiles.available()):
        st.info("Train the access model to place participants: `make train` (needs Findex 2025 microdata).")
    else:
        cut = access.cutoff()
        prof = profiles.synthetic_profiles(pilot.participant_id)
        df = pilot[["participant_id", "behaviour", "green_score", "weeks_active", "verified_kg"]].copy()
        df["access_prob"] = access.probabilities(prof)
        dec = [decide(p, g, cut) for p, g in zip(df.access_prob, df.green_score)]
        df["segment"], df["action"] = [d["segment"] for d in dec], [d["action"] for d in dec]
        df = df.join(prof[["age", "female", "digital_pay", "internet", "mobile"]].reset_index(drop=True))

        counts = df.segment.value_counts()
        cols = st.columns(4)
        for col, name in zip(cols, ["Green but invisible", "Bankable and green", "Bankable, not yet green", "Building history"]):
            col.metric(name, int(counts.get(name, 0)))
        fig = px.scatter(df, x="green_score", y="access_prob", color="segment",
                         hover_data=["participant_id", "behaviour", "digital_pay", "internet", "weeks_active"],
                         labels={"green_score": "Green Credit Score (synthetic pilot)",
                                 "access_prob": "Probability of formal borrowing (Findex 2025 model)"},
                         title="Each dot is a synthetic participant, scored by the access model trained on real data"
                               f"<br><sup>Dashed lines: access {cut:.2f} (the median adult in Sub-Saharan Africa) and "
                               f"Green Credit Score {GREEN_HIGH:.0f}</sup>")
        fig.add_hline(y=cut, line_dash="dash")
        fig.add_vline(x=GREEN_HIGH, line_dash="dash")
        st.plotly_chart(fig, use_container_width=True)
        st.caption(
            "Access probability comes from the model trained on real Global Findex 2025 data (World Bank, "
            "WLD_2024_FINDEX_v02_M): the chance an adult with this profile borrowed from a bank or mobile money "
            "provider in the past year. About 12% of adults did, so the numbers are low and the line is the median, "
            "not a lending rule. Participants and their profiles are SYNTHETIC: profiles are drawn to match the "
            "shares of urban Nigerian adults in the survey. Associations, not causes.")
        st.markdown("**Green but invisible:** a strong verified waste record, low predicted access. "
                    "Recommended action: " + decide(0, 100, cut)["action"].lower() + ".")
        st.dataframe(df[df.segment == "Green but invisible"].sort_values("green_score", ascending=False)
                     [["participant_id", "green_score", "access_prob", "digital_pay", "internet", "weeks_active",
                       "verified_kg"]].head(20).round(3), hide_index=True)

with tab_lots:
    try:
        lots = pd.DataFrame(httpx.get(f"{API}/lots", timeout=5).json())
        if lots.empty:
            st.info("No recovery lots yet. Record pickups, then build lots with `POST /lots/build`.")
        else:
            st.dataframe(lots, hide_index=True)
        st.caption("Recovered tonnes. Credits only after registration (Verra plastic; CDM AMS-III.F composting) and audit.")
    except Exception:
        st.info("Start the API (`make api`) to list lots.")

with tab_insights:
    rep = ROOT / "reports" / "access_model"
    if not (rep / "summary.json").exists() or not (rep / "validation.csv").exists():
        st.info("Train the access model: `make train` (needs Findex 2025 microdata).")
    else:
        s = json.loads((rep / "summary.json").read_text())
        NAMES = {"account": "Has an account (access)", "borrowed_formal": "Borrowed formally (qualify)",
                 "saved_formal": "Saved formally (use)", "digital_payment": "Used digital payments (use)"}
        st.subheader("Who accesses, qualifies for and uses formal finance")
        st.caption(f"Real data: {s['source']['name']}, ref {s['source']['ref']}, fieldwork {s['source']['fieldwork_year']}. "
                   f"{s['rows_modelled']:,} adults in {s['economies_modelled']} economies of {s['scope']}, survey-weighted. "
                   f"Model {s['version']} ({s['shipped_model']}). {s['intended_use']} Associations, not causes.")

        # 1. One card per outcome: how common it is and how well the model ranks people in a country it never saw
        cols = st.columns(4)
        for col, (k, name) in zip(cols, NAMES.items()):
            o = s["outcomes"][k]
            g = o["validation"][s["shipped_model"]]["grouped_cv"]
            col.metric(name, f"{100 * o['base_rate']:.0f}% of adults")
            col.caption(f"AUC {g['auc']:.2f} ({g['auc_ci95'][0]:.2f} to {g['auc_ci95'][1]:.2f}) on unseen countries")

        # 2. Validation table, both tests, shipped model
        v = pd.read_csv(rep / "validation.csv")
        v = v[v.shipped].assign(
            Outcome=lambda d: d.outcome.map(NAMES),
            Test=lambda d: d.scheme.map({"random_split": "Random split", "grouped_cv": "Country held out"}),
            AUC=lambda d: d.apply(lambda r: f"{r.auc:.3f} ({r.auc_lo:.3f} to {r.auc_hi:.3f})", axis=1),
            **{"PR-AUC": lambda d: d.apply(lambda r: f"{r.pr_auc:.3f} ({r.pr_auc_lo:.3f} to {r.pr_auc_hi:.3f})", axis=1),
               "Brier": lambda d: d.apply(lambda r: f"{r.brier:.3f} ({r.brier_lo:.3f} to {r.brier_hi:.3f})", axis=1),
               "Calibration gap (pts)": lambda d: (100 * d.calibration_gap).round(1),
               "Share with outcome": lambda d: (100 * d.base_rate).round(1).astype(str) + "%"})
        st.markdown("**How good are the models?** 95% intervals in brackets. \"Country held out\" scores every country "
                    "with a model that never saw it, the harder test.")
        st.dataframe(v[["Outcome", "Test", "AUC", "PR-AUC", "Brier", "Calibration gap (pts)", "Share with outcome"]],
                     hide_index=True, use_container_width=True)

        # 3. Drill into one outcome
        k = st.selectbox("Outcome", list(NAMES), format_func=NAMES.get, index=1, key="insight_outcome")
        o = s["outcomes"][k]
        left, right = st.columns(2)
        d = pd.read_csv(rep / "drivers_shap_all.csv").query("outcome == @k")
        left.plotly_chart(px.bar(d[::-1], x="mean_abs_shap", y="label", orientation="h",
                                 labels={"mean_abs_shap": "Mean absolute SHAP (log-odds)", "label": ""},
                                 title="What is associated with it"), use_container_width=True)
        cal = pd.read_csv(rep / "calibration.csv").query("outcome == @k")
        cal["Test"] = cal.scheme.map({"random_split": "Random split", "grouped_cv": "Country held out"})
        fig = px.line(cal, x="predicted", y="actual", color="Test", markers=True,
                      labels={"predicted": "Predicted probability", "actual": "Actual share"},
                      title="Calibration: predicted against actual, by tenth")
        top = float(max(cal.predicted.max(), cal.actual.max()))
        fig.add_shape(type="line", x0=0, y0=0, x1=top, y1=top, line=dict(dash="dot", color="grey"))
        right.plotly_chart(fig, use_container_width=True)
        notes = [f"Nigeria held out: AUC {o['nigeria_held_out']['auc']:.3f}.",
                 f"Median AUC inside one country: {o['within_country_auc_median']:.3f}."]
        if o.get("without_digital_pay"):
            notes.append(f"Without the digital-payments input: AUC {o['without_digital_pay']['random_split']['auc']:.3f} "
                         "(that link is partly built in, because mobile money needs an account).")
        else:
            notes.append("Digital payments are not an input here: they would give the answer away.")
        st.caption(" ".join(notes))

        pc = pd.read_csv(rep / f"per_country_{k}.csv").sort_values("actual")
        pc["Nigeria"] = pc.country.eq("NGA").map({True: "Nigeria", False: "Other economies"})
        figc = px.bar(pc, x="actual", y="economy", orientation="h", color="Nigeria",
                      color_discrete_map={"Nigeria": "#1b7f5c", "Other economies": "#b8c4c0"},
                      hover_data={"predicted": ":.3f", "auc": True, "n_test": True},
                      labels={"actual": "Share of adults (held-out test rows, weighted)", "economy": ""},
                      category_orders={"Nigeria": ["Nigeria", "Other economies"]},
                      title=f"{NAMES[k]} across {len(pc)} Sub-Saharan African economies", height=760)
        figc.update_layout(yaxis={"categoryorder": "array", "categoryarray": pc.economy.tolist()}, legend_title_text="")
        figc.update_xaxes(tickformat=".0%")
        st.plotly_chart(figc, use_container_width=True)

        fair = pd.read_csv(rep / "fairness_by_sex_income.csv", dtype={"female": str, "inc_q": str}).query("outcome == @k")
        fair = fair[fair.inc_q != "missing"].assign(
            Sex=lambda d: d.female.map({"1": "Women", "0": "Men"}), **{
                "Income fifth": lambda d: d.inc_q, "Predicted": lambda d: (100 * d.pred).round(1),
                "Actual": lambda d: (100 * d.actual).round(1), "Gap (pts)": lambda d: d.calibration_gap_pp.round(1),
                "People": lambda d: d.n.astype(int)})
        st.markdown("**Fairness check.** Predicted and actual share (%) by sex and household income fifth "
                    "(1 poorest, 5 richest). The gap is predicted minus actual.")
        st.dataframe(fair[["Sex", "Income fifth", "Predicted", "Actual", "Gap (pts)", "People"]], hide_index=True,
                     use_container_width=True)

        # 4. Countries side by side, straight from the survey (no model)
        if (rep / "country_comparison.csv").exists():
            st.markdown("**Inclusion across countries.** Survey shares, no model involved.")
            ccmp = pd.read_csv(rep / "country_comparison.csv")
            ssa = ccmp[ccmp.region.str.contains("Sub-Saharan")]
            ssa = ssa.assign(Highlight=ssa.country.eq("NGA").map({True: "Nigeria", False: "Other economies"}))
            scat = px.scatter(ssa, x="digital_payment", y="formal_borrowing", text="country", size="account",
                              color="Highlight", color_discrete_map={"Nigeria": "#1b7f5c", "Other economies": "#7f9bb5"},
                              hover_name="economy", hover_data={"formal_saving": ":.2f", "gender_gap_pp": ":.1f"},
                              labels={"digital_payment": "Made or received a digital payment (share of adults)",
                                      "formal_borrowing": "Borrowed formally (share of adults)"},
                              title="Economies with more digital payments tend to have more formal borrowing")
            scat.update_traces(textposition="top center", cliponaxis=False, textfont_size=10)
            scat.update_layout(legend_title_text="", height=520, margin=dict(t=70))
            scat.update_xaxes(tickformat=".0%")
            scat.update_yaxes(tickformat=".0%")
            st.plotly_chart(scat, use_container_width=True)
            ng = ccmp[ccmp.country == "NGA"].iloc[0]
            st.caption(f"Nigeria: {100 * ng.account:.0f}% have an account, {100 * ng.digital_payment:.0f}% use digital "
                       f"payments, {100 * ng.formal_saving:.0f}% saved formally, {100 * ng.formal_borrowing:.1f}% borrowed "
                       f"formally ({100 * ng.formal_borrowing_women:.1f}% of women, {100 * ng.formal_borrowing_men:.1f}% of "
                       "men). Dot size is account ownership. This is an association across countries, not a cause.")
            show = ssa[["economy", "account", "digital_payment", "formal_saving", "formal_borrowing", "gender_gap_pp", "n"]] \
                .rename(columns={"economy": "Economy", "account": "Account", "digital_payment": "Digital payments",
                                 "formal_saving": "Saved formally", "formal_borrowing": "Borrowed formally",
                                 "gender_gap_pp": "Borrowing gap, men minus women (pts)", "n": "Respondents"})
            pct = ["Account", "Digital payments", "Saved formally", "Borrowed formally"]
            show[pct] = (100 * show[pct]).round(1)
            show = show.rename(columns={c: c + " (%)" for c in pct}).round(1)
            st.dataframe(show, hide_index=True, use_container_width=True)
        with st.expander("Limits and full detail"):
            st.markdown("\n".join(f"- {n}" for n in s["notes"]))
            st.caption("Full write-up: reports/access_model/MODEL_CARD.md")
