#!/usr/bin/env python3
"""Plot CLIP + FAISS retrieval evaluation metrics from evaluate_accuracy.js JSON output."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

import matplotlib.pyplot as plt


def load_results(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as handle:
        payload = json.load(handle)
    if "metrics" not in payload or "queries" not in payload:
        raise ValueError(f"Invalid evaluation results file: {path}")
    return payload


def plot_recall_bar(metrics: dict[str, Any], output_path: Path) -> None:
    labels = ["Recall@1", "Recall@5", "Recall@10"]
    values = [
        metrics["recall_at_1_pct"],
        metrics["recall_at_5_pct"],
        metrics["recall_at_10_pct"],
    ]

    fig, ax = plt.subplots(figsize=(7, 4.5))
    bars = ax.bar(labels, values, color=["#2563eb", "#3b82f6", "#60a5fa"], width=0.55)
    ax.set_ylim(0, 100)
    ax.set_ylabel("Recall (%)")
    ax.set_title("Retrieval Recall@K (CLIP + FAISS)")
    ax.grid(axis="y", linestyle="--", alpha=0.35)

    for bar, value in zip(bars, values):
        ax.text(
            bar.get_x() + bar.get_width() / 2,
            bar.get_height() + 1.5,
            f"{value:.1f}%",
            ha="center",
            va="bottom",
            fontsize=10,
        )

    fig.tight_layout()
    fig.savefig(output_path, dpi=150)
    plt.close(fig)


def plot_latency(queries: list[dict[str, Any]], average_ms: float, output_path: Path) -> None:
    latencies = [float(q["latencyMs"]) for q in queries]
    indices = list(range(1, len(latencies) + 1))

    fig, ax = plt.subplots(figsize=(9, 4.5))
    ax.plot(indices, latencies, marker="o", markersize=3, linewidth=1.2, color="#0f766e", label="Per-query latency")
    ax.axhline(
        average_ms,
        color="#dc2626",
        linestyle="--",
        linewidth=1.4,
        label=f"Average ({average_ms:.1f} ms)",
    )
    ax.set_xlabel("Query index")
    ax.set_ylabel("Latency (ms)")
    ax.set_title("End-to-end Query Latency (embed + FAISS search)")
    ax.grid(True, linestyle="--", alpha=0.35)
    ax.legend(loc="upper right")

    fig.tight_layout()
    fig.savefig(output_path, dpi=150)
    plt.close(fig)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Generate evaluation metric plots.")
    parser.add_argument(
        "--input",
        required=True,
        help="Path to evaluation results JSON produced by evaluate_accuracy.js",
    )
    parser.add_argument(
        "--output-dir",
        default="outputs/evaluation",
        help="Directory for PNG outputs (default: outputs/evaluation)",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    results_path = Path(args.input).resolve()
    output_dir = Path(args.output_dir).resolve()
    output_dir.mkdir(parents=True, exist_ok=True)

    payload = load_results(results_path)
    metrics = payload["metrics"]
    queries = payload["queries"]

    recall_path = output_dir / "recall_at_k.png"
    latency_path = output_dir / "latency.png"

    plot_recall_bar(metrics, recall_path)
    plot_latency(queries, float(metrics["average_latency_ms"]), latency_path)

    print(f"Wrote {recall_path}")
    print(f"Wrote {latency_path}")


if __name__ == "__main__":
    main()
