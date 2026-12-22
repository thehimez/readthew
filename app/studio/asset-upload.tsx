"use client";
import { useFormStatus } from "react-dom";
import { LoaderCircle } from "lucide-react";
import { change } from "./actions";

function UploadButton() {
  const { pending } = useFormStatus();
  return (
    <button className="btn accent" type="submit" disabled={pending}>
      {pending && <LoaderCircle size={17} className="asset-upload-spinner" />}
      {pending ? "Uploading SVG…" : "Upload sanitized SVG"}
    </button>
  );
}

export function AssetUpload({
  domain,
  filename,
  returnTab = "Company assets",
  returnId = domain,
}: {
  domain: string;
  filename: string;
  returnTab?: string;
  returnId?: string;
}) {
  return (
    <form action={change} className="card stack" noValidate>
      <input type="hidden" name="tab" value={returnTab} />
      <input type="hidden" name="id" value={returnId} />
      <input type="hidden" name="op" value="asset" />
      <strong>{filename}</strong>
      <input name="domain" type="hidden" value={domain} />
      <input type="file" name="file" accept=".svg,image/svg+xml" required />
      <Input name="source" />
      <Input name="rights" />
      <UploadButton />
    </form>
  );
}

function Input({ name }: { name: string }) {
  return (
    <label>
      {name}
      <input name={name} required />
    </label>
  );
}
