import { useState } from "react";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInAnonymously,
} from "firebase/auth";
import { auth } from "../firebase";
import { Factory, LogIn, Zap } from "lucide-react";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [register, setRegister] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (fn) => {
    setError("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(e.message.replace("Firebase: ", ""));
    }
    setBusy(false);
  };

  const submit = (e) => {
    e.preventDefault();
    run(() =>
      register
        ? createUserWithEmailAndPassword(auth, email, password)
        : signInWithEmailAndPassword(auth, email, password)
    );
  };

  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="login-logo"><Factory size={30} /></div>
        <h1>Boonah Tissues FIS Hub</h1>
        <p className="muted">Unified Financial &amp; Manufacturing Integration Hub</p>

        <button className="btn demo" disabled={busy} onClick={() => run(() => signInAnonymously(auth))}>
          <Zap size={18} /> 1-Click Lecturer Demo Access
        </button>
        <p className="tiny">Enter Demo Mode (No Password Required)</p>

        <div className="divider"><span>or sign in</span></div>

        <form onSubmit={submit}>
          <label>Email</label>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@boonah.co.ls" />
          <label>Password</label>
          <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
          <button className="btn primary" disabled={busy} type="submit">
            <LogIn size={18} /> {register ? "Create account" : "Sign in"}
          </button>
        </form>
        <button className="link" onClick={() => setRegister(!register)}>
          {register ? "Already have an account? Sign in" : "No account? Create one"}
        </button>
        {error && <div className="notice err">{error}</div>}
      </div>
    </div>
  );
}
