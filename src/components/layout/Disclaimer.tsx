import Link from "next/link";

export function Disclaimer() {
  return (
    <footer className="mt-12 border-t border-line pt-5 text-xs leading-relaxed text-faint">
      <p>
        <strong className="font-medium text-muted">Knight Ledger, personal educational use only.</strong> Market data is from free, unofficial
        sources and may be delayed or incomplete. Options involve substantial risk and are not suitable for every investor.
        Simulations and probabilities are model estimates, not predictions. Nothing here is financial advice. No orders are
        placed, no money moves, and nothing executes without your explicit approval.{" "}
        <Link href="/about" className="underline decoration-line-strong underline-offset-2 hover:text-muted">Oath and data sources</Link>
      </p>
    </footer>
  );
}
