"use client";

import EmptyState from "@/components/EmptyState";
import Icon from "@/components/landing/Icon";

export default function ProductsPage() {
  return (
    <div className="pg">
      <div className="pg-bar">
        <h3 className="pg-sub">Folders</h3>
        <div className="pg-actions">
          <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" disabled title="Comes in milestone 6">
            <Icon name="plus" size={15} />
            New folder
          </button>
          <button type="button" className="lp-btn lp-btn-ghost lp-btn-sm" disabled title="Comes in milestone 6">
            <Icon name="upload" size={15} />
            Import CSV
          </button>
          <button type="button" className="lp-btn lp-btn-primary lp-btn-sm" disabled title="Comes in milestone 6">
            <Icon name="plus" size={15} />
            Add product
          </button>
        </div>
      </div>

      <div className="lp-card pg-card">
        <EmptyState
          icon="box"
          title="No products yet"
          text="Add what you sell, by hand or from a spreadsheet. Your agents write only about these products."
        />
      </div>
    </div>
  );
}
