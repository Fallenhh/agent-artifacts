# Article Title: Clear, Editorial, Descriptive

> A concise 2–3 sentence lead summary introducing the core thesis, key mechanism, or takeaway. Keep it crisp and free of filler.

---

## 1. Motivation & Problem Framing

Write in clean, focused prose paragraphs. Keep inline math compact—e.g. $O(N^2)$, $I = \text{FLOPs}/\text{Bytes}$—and reserve display blocks for equations that anchor the section.

When presenting multi-line or multi-fraction equations, stack them cleanly inside `aligned` instead of placing two wide fractions side-by-side on one line:

$$
\begin{aligned}
I &= \frac{\text{FLOPs}}{\text{Bytes Transferred}}, \\[8pt]
I_{\text{ridge}} &= \frac{\text{Peak Compute (FLOP/s)}}{\text{Memory Bandwidth (Bytes/s)}}
\end{aligned}
$$

---

## 2. Architecture & System Diagram

Use clean Mermaid diagrams (`flowchart LR` or `sequenceDiagram`) for architectural overviews:

```mermaid
flowchart LR
    A["Input Buffer<br/>(HBM / DRAM)"] -->|DMA Prefetch| B["On-Chip SRAM<br/>(VMEM)"]
    B --> C["Compute Core<br/>(Systolic / Vector)"]
    C --> B
```

### 2.1 Embedded Interactive 3D / HTML Animation (Optional)

When pairing the article with an interactive 3D artifact `<ANIM_ID>`, enable `?embed=1` in the 3D HTML so its HUD hides cleanly, then embed it as a clickable preview that opens the full interactive artifact:

<a href="/<ANIM_SLUG>" style="display:block;position:relative;border-radius:8px;overflow:hidden;border:1px solid rgba(40,40,40,0.14);margin:1.8rem 0 0.7rem;text-decoration:none;background:#f4f3ef;cursor:pointer;">
  <iframe
    src="/sandbox/<ANIM_SLUG>/<ENTRY_FILE>?embed=1"
    sandbox="allow-scripts allow-pointer-lock"
    loading="lazy"
    style="display:block;width:100%;height:420px;border:0;pointer-events:none;"
  ></iframe>
  <span style="position:absolute;inset:0;display:block;"></span>
  <span style="position:absolute;right:14px;bottom:14px;padding:6px 12px;border-radius:6px;background:rgba(255,255,255,0.92);color:#4a6b8a;font-family:'IBM Plex Sans',sans-serif;font-size:12.5px;font-weight:500;border:1px solid rgba(74,107,138,0.25);box-shadow:0 2px 10px rgba(0,0,0,0.08);">Open Full Interactive 3D View ↗</span>
</a>

*Figure 1: Short, informative caption explaining what the reader sees. Click the animation above to open the [interactive 3D artifact](/<ANIM_SLUG>).*

---

## 3. Quantitative Comparison

Use concise booktabs-style Markdown tables. Bold the primary/featured row label (`**Our Method**`) so the viewer highlights it automatically with a subtle tint:

| Method | Compute | Memory Traffic | Throughput |
| :--- | :---: | :---: | :---: |
| Baseline A | $O(N^3)$ | $O(N^3)$ | $1.0\times$ |
| Baseline B | $O(N^3)$ | $O(N^2)$ | $2.4\times$ |
| **Proposed** | $O(N^3)$ | $O(N^2)$ | **$5.1\times$** |

---

## 4. Takeaways

Close with a brief synthesis paragraph. Do **not** manually add a footer, date, hashtags, or top nav—the Agent Artifacts viewer renders the quiet left TOC and bottom colophon automatically.
