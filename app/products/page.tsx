"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import ConfirmDelete from "@/components/ConfirmDelete";
import CsvPicker from "@/components/CsvPicker";
import EmptyState from "@/components/EmptyState";
import Icon from "@/components/landing/Icon";
import Modal from "@/components/Modal";
import {
  addProduct,
  editProduct,
  getCatalog,
  importProductCSV,
  moveProduct,
  newFolder,
  reembedCatalog,
  removeFolder,
  removeProduct,
} from "@/lib/products/actions";
import type { Catalog, FolderRow, ProductRow } from "@/lib/products/store";
import { useApp } from "@/lib/store";

const UNFILED = "unfiled";
const NEW_FOLDER = "__new_folder__";
type View = null | string; // null = all folders; "unfiled"; or a folder id
type ModalKind = null | "folder" | "product" | "import";

export default function ProductsPage() {
  const { showToast } = useApp();
  const [cat, setCat] = useState<(Catalog & { aiReady: boolean }) | null>(null);
  const [view, setView] = useState<View>(null);
  const [modal, setModal] = useState<ModalKind>(null);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [folderFor, setFolderFor] = useState<ProductRow | null>(null);
  const [teaching, setTeaching] = useState(false);

  const load = useCallback(async () => {
    try {
      setCat(await getCatalog());
    } catch {
      showToast("Couldn't load your products. Please refresh the page.", "error");
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!cat) {
    return (
      <div className="pg">
        <p className="pg-note">Loading products…</p>
      </div>
    );
  }

  const folder = view && view !== UNFILED ? cat.folders.find((f) => f.id === view) : null;
  const inView = cat.products.filter((p) => (view === UNFILED ? !p.folderId : p.folderId === view));
  const unfiled = cat.products.filter((p) => !p.folderId);
  const notUnderstood = cat.products.filter((p) => !p.understood).length;
  const currentFolderId = folder ? folder.id : null;

  async function teach() {
    setTeaching(true);
    const res = await reembedCatalog();
    setTeaching(false);
    if (!res.ok) return showToast(res.error, "error");
    showToast(res.left ? `${res.fixed} done, ${res.left} still not understood. Try again later.` : `The AI now understands all your products`);
    void load();
  }

  async function delFolder(f: FolderRow) {
    const res = await removeFolder(f.id);
    if (!res.ok) return showToast(res.error, "error");
    showToast(`${f.name} deleted. Its products moved to Unfiled.`);
    setView(null);
    void load();
  }

  async function move(productId: string, to: string) {
    const res = await moveProduct(productId, to === UNFILED ? null : to);
    if (!res.ok) return showToast(res.error, "error");
    showToast("Product moved");
    void load();
  }

  async function del(productId: string, name: string) {
    const res = await removeProduct(productId);
    if (!res.ok) return showToast(res.error, "error");
    showToast(`${name} deleted`);
    void load();
  }

  return (
    <div className="pg">
      <div className="pg-bar">
        {view === null ? (
          <h3 className="pg-sub">Folders</h3>
        ) : (
          <div className="pr-crumb">
            <button type="button" className="lp-auth-backlink pr-back" onClick={() => setView(null)}>
              <Icon name="arrow-left" size={15} />
              All products
            </button>
            <h3 className="pg-sub">{folder ? folder.name : "Unfiled"}</h3>
          </div>
        )}
        <div className="pg-actions">
          {folder && <ConfirmDelete label="Delete folder" onConfirm={() => void delFolder(folder)} />}
          {view === null && (
            <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" onClick={() => setModal("folder")}>
              <Icon name="plus" size={15} />
              New folder
            </button>
          )}
          <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" onClick={() => setModal("import")}>
            <Icon name="upload" size={15} />
            Import CSV
          </button>
          <button type="button" className="lp-btn lp-btn-primary lp-btn-sm" onClick={() => setModal("product")}>
            <Icon name="plus" size={15} />
            Add product
          </button>
        </div>
      </div>

      {!cat.aiReady ? (
        <p className="wz-note is-soon pr-note">
          <Icon name="alert" size={16} />
          <span>
            The AI isn&apos;t set up yet. Products still save, and agents find them by keywords. Once the Gemini key is
            added, the AI can understand them too.
          </span>
        </p>
      ) : notUnderstood > 0 ? (
        <p className="wz-note pr-note">
          <Icon name="sparkle" size={16} />
          <span>
            The AI doesn&apos;t understand {notUnderstood} {notUnderstood === 1 ? "product" : "products"} yet.
          </span>
          <button type="button" className="lp-btn lp-btn-ink lp-btn-sm pr-note-btn" onClick={teach} disabled={teaching}>
            {teaching ? "Working…" : "Fix now"}
          </button>
        </p>
      ) : null}

      {view === null ? (
        cat.products.length === 0 && cat.folders.length === 0 ? (
          <div className="lp-card pg-card">
            <EmptyState
              icon="box"
              title="No products yet"
              text="Add what you sell, by hand or from a spreadsheet. Your agents write only about these products."
            />
          </div>
        ) : (
          <div className="pr-folders">
            {cat.folders.map((f) => {
              const n = cat.products.filter((p) => p.folderId === f.id).length;
              return (
                <button key={f.id} type="button" className="lp-card pr-folder" onClick={() => setView(f.id)}>
                  <span className="lp-icon-tile">
                    <Icon name="box" size={18} />
                  </span>
                  <span className="pr-folder-name">{f.name}</span>
                  <span className="wz-hint">
                    {n} {n === 1 ? "product" : "products"}
                  </span>
                </button>
              );
            })}
            <button type="button" className="lp-card pr-folder is-unfiled" onClick={() => setView(UNFILED)}>
              <span className="lp-icon-tile">
                <Icon name="grid" size={18} />
              </span>
              <span className="pr-folder-name">Unfiled</span>
              <span className="wz-hint">
                {unfiled.length} {unfiled.length === 1 ? "product" : "products"}
              </span>
            </button>
          </div>
        )
      ) : folder === undefined ? (
        <div className="lp-card pg-card">
          <EmptyState icon="box" title="Folder not found" text="This folder was deleted." />
        </div>
      ) : inView.length === 0 ? (
        <div className="lp-card pg-card">
          <EmptyState icon="box" title="No products here yet" text="Add a product or import a CSV into this folder." />
        </div>
      ) : (
        <div className="lp-card tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Price</th>
                <th>Move</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {inView.map((p) => (
                <tr key={p.id}>
                  <td className="tbl-main">
                    <span className="tbl-name">{p.name}</span>
                    {p.description && <span className="tbl-sub">{p.description}</span>}
                    {Object.keys(p.attributes ?? {}).length > 0 && (
                      <span className="tbl-attrs">
                        {Object.entries(p.attributes).map(([k, v]) => (
                          <span key={k} className="wz-chip">
                            {k}: {v}
                          </span>
                        ))}
                      </span>
                    )}
                  </td>
                  <td>{p.category || "—"}</td>
                  <td className="tbl-nowrap">{p.price || "—"}</td>
                  <td>
                    <select
                      className="lp-field ad-select tbl-select"
                      aria-label={`Move ${p.name} to a folder`}
                      value=""
                      onChange={(e) => {
                        const to = e.target.value;
                        if (to === NEW_FOLDER) setFolderFor(p);
                        else if (to) void move(p.id, to);
                      }}
                    >
                      <option value="">Move…</option>
                      <option value={NEW_FOLDER}>+ New folder…</option>
                      {p.folderId && <option value={UNFILED}>Unfiled</option>}
                      {cat.folders
                        .filter((f) => f.id !== p.folderId)
                        .map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                    </select>
                  </td>
                  <td className="tbl-end">
                    <span className="tbl-actions">
                      <button
                        type="button"
                        className="lp-btn lp-btn-ghost lp-btn-sm"
                        aria-label={`Edit ${p.name}`}
                        onClick={() => setEditing(p)}
                      >
                        <Icon name="pen" size={14} />
                        Edit
                      </button>
                      <ConfirmDelete iconOnly ariaLabel={`Delete ${p.name}`} onConfirm={() => void del(p.id, p.name)} />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={modal === "folder"} onClose={() => setModal(null)} title="New folder" width={440}>
        {modal === "folder" && (
          <FolderForm
            onDone={(f) => {
              setModal(null);
              if (f) {
                showToast(`${f.name} created`);
                void load();
              }
            }}
          />
        )}
      </Modal>
      <Modal open={Boolean(folderFor)} onClose={() => setFolderFor(null)} title="New folder" width={440}>
        {folderFor && (
          <FolderForm
            key={folderFor.id}
            note={`${folderFor.name} will move into the new folder.`}
            onDone={async (f) => {
              const p = folderFor;
              setFolderFor(null);
              if (!f) return;
              const res = await moveProduct(p.id, f.id);
              if (!res.ok) {
                showToast(`${f.name} created, but ${p.name} couldn't move. Try again.`, "error");
              } else {
                showToast(`${f.name} created. ${p.name} moved into it.`);
              }
              void load();
            }}
          />
        )}
      </Modal>
      <Modal open={modal === "product"} onClose={() => setModal(null)} title="Add product">
        {modal === "product" && (
          <ProductForm
            folders={cat.folders}
            folderId={currentFolderId}
            onDone={(name) => {
              setModal(null);
              if (name) {
                showToast(`${name} added`);
                void load();
              }
            }}
          />
        )}
      </Modal>
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit product">
        {editing && (
          <ProductForm
            key={editing.id}
            folders={cat.folders}
            folderId={editing.folderId}
            product={editing}
            onDone={(name) => {
              setEditing(null);
              if (name) {
                showToast(`${name} saved`);
                void load();
              }
            }}
          />
        )}
      </Modal>
      <Modal open={modal === "import"} onClose={() => setModal(null)} title="Import products from CSV">
        {modal === "import" && (
          <ImportForm
            folders={cat.folders}
            folderId={currentFolderId}
            onDone={(msg) => {
              setModal(null);
              if (msg) {
                showToast(msg);
                void load();
              }
            }}
          />
        )}
      </Modal>
    </div>
  );
}

function FolderSelect({ folders, value, onChange }: { folders: FolderRow[]; value: string; onChange: (v: string) => void }) {
  return (
    <label className="lp-auth-field">
      <span>Folder</span>
      <select className="lp-field ad-select" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Unfiled</option>
        {folders.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function FolderForm({ onDone, note }: { onDone: (f: FolderRow | null) => void; note?: string }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError("Give the folder a name.");
    setBusy(true);
    const res = await newFolder(name);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    onDone(res.folder);
  }

  return (
    <form className="tm-form" onSubmit={save} noValidate>
      <label className="lp-auth-field">
        <span>Folder name</span>
        <input
          className="lp-field"
          value={name}
          placeholder="e.g. Subscriptions"
          maxLength={80}
          autoFocus
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      {note && <p className="wz-hint">{note}</p>}
      {error && <p className="tm-error">{error}</p>}
      <div className="tm-actions">
        <button type="button" className="lp-btn lp-btn-ghost" onClick={() => onDone(null)}>
          Cancel
        </button>
        <button type="submit" className="lp-btn lp-btn-primary" disabled={busy}>
          {busy ? "Creating…" : "Create"}
        </button>
      </div>
    </form>
  );
}

function ProductForm({
  folders,
  folderId,
  product,
  onDone,
}: {
  folders: FolderRow[];
  folderId: string | null;
  /** When given, the form edits this product instead of adding a new one. */
  product?: ProductRow;
  onDone: (name: string | null) => void;
}) {
  const [f, setF] = useState({
    name: product?.name ?? "",
    category: product?.category ?? "",
    price: product?.price ?? "",
    description: product?.description ?? "",
  });
  const [folder, setFolder] = useState(folderId ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!f.name.trim()) return setError("A product name is required.");
    setBusy(true);
    const input = { ...f, folderId: folder || null };
    const res = product ? await editProduct(product.id, input) : await addProduct(input);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    onDone(res.product.name);
  }

  return (
    <form className="tm-form" onSubmit={save} noValidate>
      <label className="lp-auth-field">
        <span>Name</span>
        <input className="lp-field" value={f.name} maxLength={160} autoFocus onChange={set("name")} />
      </label>
      <div className="pr-two">
        <label className="lp-auth-field">
          <span>Category</span>
          <input className="lp-field" value={f.category} maxLength={80} placeholder="e.g. Service" onChange={set("category")} />
        </label>
        <label className="lp-auth-field">
          <span>Price</span>
          <input className="lp-field" value={f.price} maxLength={60} placeholder="e.g. $49 / month" onChange={set("price")} />
        </label>
      </div>
      <label className="lp-auth-field">
        <span>Description</span>
        <textarea
          className="lp-field wz-textarea"
          value={f.description}
          maxLength={2000}
          placeholder="What it is, who it's for, and why it helps."
          onChange={set("description")}
        />
      </label>
      <FolderSelect folders={folders} value={folder} onChange={setFolder} />
      {error && <p className="tm-error">{error}</p>}
      <div className="tm-actions">
        <button type="button" className="lp-btn lp-btn-ghost" onClick={() => onDone(null)}>
          Cancel
        </button>
        <button type="submit" className="lp-btn lp-btn-primary" disabled={busy}>
          {product ? (busy ? "Saving…" : "Save changes") : busy ? "Adding…" : "Add product"}
        </button>
      </div>
    </form>
  );
}

function ImportForm({
  folders,
  folderId,
  onDone,
}: {
  folders: FolderRow[];
  folderId: string | null;
  onDone: (msg: string | null) => void;
}) {
  const [text, setText] = useState("");
  const [folder, setFolder] = useState(folderId ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run() {
    if (!text) return setError("Choose a CSV file first.");
    setBusy(true);
    setError("");
    const res = await importProductCSV(text, folder || null);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    const parts = [`Imported ${res.added} ${res.added === 1 ? "product" : "products"}`];
    if (res.skipped) parts.push(`${res.skipped} skipped with no name`);
    if (res.tooMany) parts.push("only the first 200 rows were read");
    onDone(parts.join(" · "));
  }

  return (
    <div className="tm-form">
      <p className="pg-note">
        The first row must be the column names. We read <strong>name</strong>, <strong>description</strong>,{" "}
        <strong>price</strong> and <strong>category</strong>. Any other column, like location, is kept as an extra detail.
        Up to 200 rows.
      </p>
      <CsvPicker onText={(t) => setText(t)} />
      <FolderSelect folders={folders} value={folder} onChange={setFolder} />
      {error && <p className="tm-error">{error}</p>}
      <div className="tm-actions">
        <button type="button" className="lp-btn lp-btn-ghost" onClick={() => onDone(null)}>
          Cancel
        </button>
        <button type="button" className="lp-btn lp-btn-primary" onClick={run} disabled={busy || !text}>
          {busy ? "Importing…" : "Import"}
        </button>
      </div>
    </div>
  );
}
