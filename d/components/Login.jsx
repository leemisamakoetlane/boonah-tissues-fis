import { useState } from "react";
import { signInWithEmailAndPassword } from "firebase/auth";
import { auth } from "../firebase";
import { Factory, LogIn, ShieldCheck } from "lucide-react";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setError("Access Denied: Invalid credentials or account not provisioned by administrator.");
    }
    setBusy(false);
  };

  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="login-logo"><Factory size={30} /></div>
        <h1>Boonah Tissues FIS Hub</h1>
        <p className="muted">Unified Financial &amp; Manufacturing Integration Hub</p>

        <form onSubmit={submit}>
          <label>Work Email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="staff@boonah.co.ls"
          />
          <label>Password</label>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
          <button className="btn primary" disabled={busy} type="submit">
            <LogIn size={18} /> {busy ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <p className="tiny" style={{ marginTop: "14px", display: "flex", alignItems: "center", justifyContent: "center", gap: "5px" }}>
          <ShieldCheck size={14} /> Authorized Personnel Only • Accounts managed via Firebase
        </p>

        {error && <div className="notice err">{error}</div>}
      </div>
    </div>
  );
}
