"use client";

import { useRef, useState } from "react";
import Icon from "./landing/Icon";

/** Lets the user pick a .csv file and hands back its text. */
export default function CsvPicker({ onText }: { onText: (text: string, fileName: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  async function pick(file: File | undefined) {
    setError("");
    if (!file) return;
    if (file.size > 2_000_000) {
      setError("That file is too big. Keep it under 2 MB.");
      return;
    }
    setName(file.name);
    onText(await file.text(), file.name);
  }

  return (
    <div className="csv-pick">
      <input
        ref={input}
        type="file"
        accept=".csv,text/csv"
        className="csv-input"
        onChange={(e) => void pick(e.target.files?.[0])}
      />
      <button type="button" className="csv-drop" onClick={() => input.current?.click()}>
        <Icon name="upload" size={20} />
        <span>{name ? name : "Choose a CSV file"}</span>
        <span className="wz-hint">{name ? "Click to choose a different file" : "Save your spreadsheet as CSV first"}</span>
      </button>
      {error && <p className="tm-error">{error}</p>}
    </div>
  );
}
