import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { LoadingSpinnerComponent } from '../../shared/loading-spinner/loading-spinner.component';
import { NativeToggleDirective } from '../../shared/native-toggle.directive';
import { apiErrorMessage } from '../../shared/form-validation';
import { AuthService } from '../../auth.service';
import { CategoryResponse, InvoiceInventoryApiService, ProductResponse, StockReceiptResponse, StockRow, SupplierResponse, TaxProfileResponse, TransferResponse } from '../invoice-inventory-api.service';

interface ProductSkuDraft { id?: number; skuCode: string; barcode: string; unitOfMeasure: string; defaultSalePrice: number | null; defaultCostPrice: number | null; taxProfileId: number | null; hasExpiry: boolean; active: boolean; branchSalePrice: number | null; branchAvailable: boolean; openingStock: number | null; }
interface InventorySkuOption { id: number; label: string; available: number; trackInventory: boolean; }

@Component({
  selector: 'app-inventory-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, LoadingSpinnerComponent, NativeToggleDirective],
  templateUrl: './inventory-list.component.html',
  styleUrls: ['./inventory-list.component.scss'],
})
export class InventoryListComponent implements OnInit {
  rows: StockRow[] = [];
  loading = false;
  error = '';
  search = '';
  category: number | null = null;
  lowStock = false;
  expiryDays: number | null = null;
  suppliers: SupplierResponse[] = [];
  showSuppliers = false;
  section: 'products' | 'stock' | 'suppliers' | 'receipts' | 'transfers' = 'stock';
  products: ProductResponse[] = [];
  inventorySkus: InventorySkuOption[] = [];
  categories: CategoryResponse[] = [];
  taxProfiles: TaxProfileResponse[] = [];
  productSearch = '';
  productForm = this.emptyProduct();
  categoryForm = { id: 0, categoryCode: '', categoryName: '', parentId: null as number | null, displayOrder: 0 };
  receipts: StockReceiptResponse[] = [];
  transfers: TransferResponse[] = [];
  pageSize = 10;
  stockPage = 0;
  categoryPage = 0;
  productPage = 0;
  supplierPage = 0;
  receiptPage = 0;
  transferPage = 0;
  receiptForm = { supplierId: null as number | null, supplierInvoiceReference: '', skuId: null as number | null, quantity: 1, unitCost: null as number | null, batchNumber: '', expiresOn: '', notes: '' };
  adjustmentForm = { skuId: null as number | null, movementType: 'ADJUSTMENT_IN', quantity: 1, batchId: null as number | null, reasonCode: '', notes: '' };
  transferForm = { id: 0, destinationBranchId: null as number | null, skuId: null as number | null, batchId: null as number | null, quantity: 1, notes: '' };
  transferStatus = '';
  supplierForm = { id: 0, supplierName: '', phone: '', email: '', taxNumber: '' };
  saving = false;
  notice = '';

  constructor(private api: InvoiceInventoryApiService, private auth: AuthService, private cdr: ChangeDetectorRef) {}

  get canManageProducts() { return this.auth.getUser()?.role?.toLowerCase() === 'admin'; }

  ngOnInit() { this.load(); }

  load() {
    this.loading = true;
    this.error = '';
    const expiry = this.expiryDays == null ? undefined : new Date(Date.now() + this.expiryDays * 86400000).toISOString().slice(0, 10);
    this.api.searchStock({ search: this.search.trim(), categoryId: this.category ?? undefined, lowStock: this.lowStock || undefined, expiringBefore: expiry }).subscribe({
      next: (result) => {
        this.rows = this.asArray(result).map((row: any) => ({ ...row, onHand: Number(row.quantityOnHand ?? row.onHand ?? 0), reserved: Number(row.quantityReserved ?? row.reserved ?? 0), available: Number(row.availableQuantity ?? row.available ?? 0) }));
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.error = apiErrorMessage(error, 'Unable to load inventory.');
        this.rows = [];
        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  pagedStockRows(): StockRow[] { return this.pagedSlice(this.rows, this.stockPage, this.pageSize); }
  pagedCategories(): CategoryResponse[] { return this.pagedSlice(this.categories, this.categoryPage, this.pageSize); }
  pagedProducts(): ProductResponse[] { return this.pagedSlice(this.products, this.productPage, this.pageSize); }
  pagedSuppliers(): SupplierResponse[] { return this.pagedSlice(this.suppliers, this.supplierPage, this.pageSize); }
  pagedReceipts(): StockReceiptResponse[] { return this.pagedSlice(this.receipts, this.receiptPage, this.pageSize); }
  pagedTransfers(): TransferResponse[] { return this.pagedSlice(this.transfers, this.transferPage, this.pageSize); }

  pageCountFor(items: unknown[]): number { return Math.max(1, Math.ceil(items.length / this.pageSize)); }

  private pagedSlice<T>(items: T[], page: number, size: number): T[] {
    if (!items.length) return [];
    const safePage = Math.max(0, page);
    const start = safePage * size;
    return items.slice(start, start + size);
  }

  openSection(value: 'products' | 'stock' | 'suppliers' | 'receipts' | 'transfers') { this.section = value; this.showSuppliers = value === 'suppliers'; this.error = ''; this.notice = ''; if (value === 'products') this.loadProducts(); else if (value === 'stock') { this.loadInventorySkus(); this.load(); } else if (value === 'suppliers') this.loadSuppliers(); else if (value === 'receipts') { this.loadInventorySkus(); this.loadSuppliers(); this.loadReceipts(); } else { this.loadInventorySkus(); this.loadTransfers(); } }
  toggleSuppliers() { this.openSection(this.section === 'suppliers' ? 'stock' : 'suppliers'); }
  loadSuppliers() { this.api.getSuppliers(true).subscribe({ next: values => { this.suppliers = values; this.cdr.detectChanges(); }, error: e => { this.error = apiErrorMessage(e, 'Unable to load suppliers.'); this.cdr.detectChanges(); } }); }
  editSupplier(value: SupplierResponse) { this.supplierForm = { id: value.id, supplierName: value.supplierName, phone: value.phone || '', email: value.email || '', taxNumber: value.taxNumber || '' }; }
  resetSupplier() { this.supplierForm = { id: 0, supplierName: '', phone: '', email: '', taxNumber: '' }; }
  saveSupplier() { if (!this.supplierForm.supplierName.trim()) { this.error = 'Supplier name is required.'; return; } this.saving = true; const request = this.supplierForm.id ? this.api.updateSupplier(this.supplierForm.id, this.supplierForm) : this.api.createSupplier(this.supplierForm); request.subscribe({ next: () => { this.saving = false; this.notice = 'Supplier saved.'; this.resetSupplier(); this.loadSuppliers(); this.cdr.detectChanges(); }, error: e => { this.saving = false; this.error = apiErrorMessage(e, 'Unable to save supplier.'); this.cdr.detectChanges(); } }); }
  toggleSupplier(value: SupplierResponse) { this.saving = true; const request = value.active ? this.api.deactivateSupplier(value.id) : this.api.reactivateSupplier(value.id); (request as any).subscribe({ next: () => { this.saving = false; this.loadSuppliers(); this.cdr.detectChanges(); }, error: (e: unknown) => { this.saving = false; this.error = apiErrorMessage(e, 'Unable to update supplier.'); this.cdr.detectChanges(); } }); }

  loadProducts() {
    this.loading = true;
    this.api.searchProducts({ search: this.productSearch.trim() || undefined, page: 0, size: 100 }).subscribe({
      next: value => { this.products = this.asArray(value); this.loading = false; this.cdr.detectChanges(); },
      error: e => { this.loading = false; this.error = apiErrorMessage(e, 'Unable to load products.'); this.cdr.detectChanges(); },
    });
    this.api.getCategories(true).subscribe({ next: value => { this.categories = this.asArray(value); this.cdr.detectChanges(); } });
    this.api.getTaxProfiles().subscribe({ next: value => { this.taxProfiles = this.asArray(value); this.cdr.detectChanges(); } });
  }

  private loadInventorySkus() {
    this.api.searchProducts({ page: 0, size: 100 }).subscribe({
      next: value => {
        this.inventorySkus = this.asArray(value)
          .filter((product: ProductResponse) => product.active !== false && product.productType === 'RETAIL')
          .flatMap((product: ProductResponse) => (product.skus || [])
            .filter(sku => sku.active !== false && sku.availableAtBranch !== false)
            .map(sku => ({
              id: sku.id,
              label: `${product.productName || product.name} - ${sku.skuCode}`,
              available: Number(sku.availableQuantity ?? 0),
              trackInventory: product.trackInventory !== false,
            })));
        this.cdr.detectChanges();
      },
      error: e => { this.error = apiErrorMessage(e, 'Unable to load branch SKUs.'); this.cdr.detectChanges(); },
    });
  }

  addSku() { if (!this.productForm.id) this.productForm.skus.push(this.emptySku()); }
  removeSku(index: number) { if (!this.productForm.id && this.productForm.skus.length > 1) this.productForm.skus.splice(index, 1); }
  setStockPolicy(trackInventory: boolean) {
    this.productForm.trackInventory = trackInventory;
    if (!trackInventory) this.productForm.skus.forEach(sku => { sku.openingStock = null; sku.hasExpiry = false; });
    this.cdr.detectChanges();
  }
  resetProduct() { this.productForm = this.emptyProduct(); }
  editProduct(product: ProductResponse) {
    this.productForm = { id: product.id, productCode: product.productCode, productName: product.productName || '', description: product.description || '', categoryId: product.categoryId || null, trackInventory: product.trackInventory !== false, skus: (product.skus || []).map(sku => ({ id: sku.id, skuCode: sku.skuCode || '', barcode: sku.barcode || '', unitOfMeasure: sku.unitOfMeasure || 'PIECE', defaultSalePrice: Number(sku.defaultSalePrice ?? sku.salePrice ?? 0), defaultCostPrice: sku.defaultCostPrice == null ? null : Number(sku.defaultCostPrice), taxProfileId: sku.taxProfileId || null, hasExpiry: !!sku.hasExpiry, active: sku.active !== false, branchSalePrice: Number(sku.salePrice ?? sku.defaultSalePrice ?? 0), branchAvailable: sku.availableAtBranch !== false, openingStock: null })) };
    scrollTo({ top: 0, behavior: 'smooth' });
  }

  saveProduct() {
    const form = this.productForm;
    if (!form.productCode.trim() || !form.productName.trim() || !form.categoryId || form.skus.some(s => !s.skuCode.trim() || s.defaultSalePrice == null)) { this.error = 'Product code, name, category, SKU code and sale price are required.'; return; }
    const skus = form.skus.map(s => ({ id: s.id, skuCode: s.skuCode, barcode: s.barcode || undefined, unitOfMeasure: s.unitOfMeasure, defaultSalePrice: s.defaultSalePrice, defaultCostPrice: s.defaultCostPrice, taxProfileId: s.taxProfileId, hasExpiry: s.hasExpiry, active: s.active }));
    const trackInventory = form.trackInventory === true;
    const payload = form.id ? { productName: form.productName, description: form.description || undefined, categoryId: form.categoryId, trackInventory, skus }
      : { productCode: form.productCode, productName: form.productName, description: form.description || undefined, categoryId: form.categoryId, productType: 'RETAIL', trackInventory, skus };
    this.saving = true;
    const request = form.id ? this.api.updateProduct(form.id, payload) : this.api.createProduct(payload);
    request.subscribe({ next: product => {
      const drafts = form.skus; let remaining = product.skus?.length || 0;
      if (!remaining) return this.finishProductSave();
      product.skus?.forEach((sku, index) => this.api.configureBranchSku(sku.id, { salePriceOverride: drafts[index]?.branchSalePrice ?? drafts[index]?.defaultSalePrice, isAvailable: drafts[index]?.branchAvailable ?? true }).subscribe({ next: () => { if (--remaining === 0) this.recordOpeningStock(product, drafts); }, error: e => { this.saving = false; this.error = apiErrorMessage(e, 'Product saved but branch configuration failed.'); this.cdr.detectChanges(); } }));
    }, error: e => { this.saving = false; this.error = apiErrorMessage(e, 'Unable to save product.'); this.cdr.detectChanges(); } });
  }

  toggleProduct(product: ProductResponse) { const request = product.active ? this.api.deactivateProduct(product.id) : this.api.reactivateProduct(product.id); this.runOperation(request, product.active ? 'Product deactivated.' : 'Product reactivated.', () => this.loadProducts()); }
  get activeCategories() { return this.categories.filter(category => category.active); }
  editCategory(category: CategoryResponse) { this.categoryForm = { id: category.id, categoryCode: category.categoryCode, categoryName: category.categoryName, parentId: category.parentId || null, displayOrder: category.displayOrder || 0 }; }
  resetCategory() { this.categoryForm = { id: 0, categoryCode: '', categoryName: '', parentId: null, displayOrder: 0 }; }
  saveCategory() { const form = this.categoryForm; if (!form.categoryCode.trim() || !form.categoryName.trim()) { this.error = 'Category code and name are required.'; return; } const payload = { categoryCode: form.categoryCode, categoryName: form.categoryName, parentId: form.parentId, displayOrder: form.displayOrder }; this.runOperation(form.id ? this.api.updateCategory(form.id, payload) : this.api.createCategory(payload), form.id ? 'Category updated.' : 'Category created.', () => { this.resetCategory(); this.loadProducts(); }); }
  toggleCategory(category: CategoryResponse) { const request = category.active ? this.api.deactivateCategory(category.id) : this.api.reactivateCategory(category.id); this.runOperation(request, category.active ? 'Category deactivated.' : 'Category reactivated.', () => { if (this.categoryForm.id === category.id) this.resetCategory(); this.loadProducts(); }); }
  private recordOpeningStock(product: ProductResponse, drafts: ProductSkuDraft[]) {
    const entries = product.trackInventory === false ? [] : (product.skus || []).map((sku, index) => ({ sku, quantity: Number(drafts[index]?.openingStock || 0) })).filter(entry => entry.quantity > 0);
    let remaining = entries.length;
    if (!remaining) { this.finishProductSave(); return; }
    entries.forEach(entry => this.api.createAdjustment({ skuId: entry.sku.id, movementType: 'OPENING_STOCK', quantity: entry.quantity, reasonCode: 'INITIAL_SETUP', notes: `Opening stock recorded while creating ${product.productName || product.productCode}` }, crypto.randomUUID()).subscribe({
      next: () => { if (--remaining === 0) this.finishProductSave(); },
      error: e => { this.saving = false; this.error = apiErrorMessage(e, 'Product was saved, but opening stock could not be recorded. Use Inventory → Stock to retry.'); this.cdr.detectChanges(); },
    }));
  }
  private finishProductSave() { this.saving = false; this.notice = 'Product, branch availability and opening stock saved.'; this.resetProduct(); this.loadProducts(); this.cdr.detectChanges(); }
  private emptySku(): ProductSkuDraft { return { skuCode: '', barcode: '', unitOfMeasure: 'PIECE', defaultSalePrice: null, defaultCostPrice: null, taxProfileId: null, hasExpiry: false, active: true, branchSalePrice: null, branchAvailable: true, openingStock: null }; }
  private emptyProduct() { return { id: 0, productCode: '', productName: '', description: '', categoryId: null as number | null, trackInventory: true, skus: [this.emptySku()] }; }

  saveAdjustment() { const f = this.adjustmentForm; if (!f.skuId || f.quantity <= 0 || !f.reasonCode.trim() || !f.notes.trim()) { this.error = 'SKU, positive quantity, reason and notes are required.'; return; } this.runOperation(this.api.createAdjustment({ ...f, batchId: f.batchId || undefined }, crypto.randomUUID()), 'Stock adjustment recorded.', () => { this.adjustmentForm = { skuId: null, movementType: 'ADJUSTMENT_IN', quantity: 1, batchId: null, reasonCode: '', notes: '' }; this.loadInventorySkus(); this.load(); }); }
  loadReceipts() { this.loading = true; this.api.searchReceipts({ page: 0, size: 100 }).subscribe({ next: result => { this.receipts = this.asArray(result); this.loading = false; this.cdr.detectChanges(); }, error: e => { this.loading = false; this.error = apiErrorMessage(e, 'Unable to load receipts.'); this.cdr.detectChanges(); } }); }
  saveReceipt() { const f = this.receiptForm; if (!f.skuId || f.quantity <= 0) { this.error = 'SKU and positive quantity are required.'; return; } const payload = { supplierId: f.supplierId, supplierInvoiceReference: f.supplierInvoiceReference || undefined, notes: f.notes || undefined, items: [{ skuId: f.skuId, quantity: f.quantity, unitCost: f.unitCost, batchNumber: f.batchNumber || undefined, expiresOn: f.expiresOn || undefined }] }; this.runOperation(this.api.createReceipt(payload, crypto.randomUUID()), 'Stock receipt recorded.', () => { this.receiptForm = { supplierId: null, supplierInvoiceReference: '', skuId: null, quantity: 1, unitCost: null, batchNumber: '', expiresOn: '', notes: '' }; this.loadInventorySkus(); this.loadReceipts(); }); }
  loadTransfers() { this.loading = true; this.api.searchTransfers({ status: this.transferStatus || undefined, page: 0, size: 100 }).subscribe({ next: result => { this.transfers = this.asArray(result); this.loading = false; this.cdr.detectChanges(); }, error: e => { this.loading = false; this.error = apiErrorMessage(e, 'Unable to load transfers.'); this.cdr.detectChanges(); } }); }
  saveTransfer() { const f = this.transferForm; if (!f.destinationBranchId || !f.skuId || f.quantity <= 0) { this.error = 'Destination branch, SKU and positive quantity are required.'; return; } const payload = { destinationBranchId: f.destinationBranchId, notes: f.notes || undefined, items: [{ skuId: f.skuId, batchId: f.batchId || undefined, quantity: f.quantity }] }; this.runOperation(f.id ? this.api.updateTransfer(f.id, payload) : this.api.createTransfer(payload, crypto.randomUUID()), 'Transfer draft saved.', () => { this.resetTransfer(); this.loadTransfers(); }); }
  editTransfer(value: TransferResponse) { const line = value.items?.[0]; this.transferForm = { id: value.id, destinationBranchId: value.destinationBranchId || null, skuId: line?.skuId || null, batchId: line?.batchId || null, quantity: line?.requestedQuantity || 1, notes: value.notes || '' }; }
  resetTransfer() { this.transferForm = { id: 0, destinationBranchId: null, skuId: null, batchId: null, quantity: 1, notes: '' }; }
  deleteTransfer(value: TransferResponse) { if (confirm(`Delete ${value.transferNumber || 'this draft'}?`)) this.runOperation(this.api.deleteTransfer(value.id), 'Transfer deleted.', () => this.loadTransfers()); }
  dispatchTransfer(value: TransferResponse) { if (confirm(`Dispatch ${value.transferNumber || 'this transfer'}?`)) this.runOperation(this.api.dispatchTransfer(value.id, crypto.randomUUID()), 'Transfer dispatched.', () => this.loadTransfers()); }
  receiveTransfer(value: TransferResponse) { const items = (value.items || []).map(item => ({ transferItemId: item.id, receivedQuantity: item.dispatchedQuantity, varianceReason: '' })); if (confirm(`Receive all dispatched quantities for ${value.transferNumber || 'this transfer'}?`)) this.runOperation(this.api.receiveTransfer(value.id, { items }, crypto.randomUUID()), 'Transfer received.', () => this.loadTransfers()); }
  private runOperation(request: any, message: string, next: () => void) { this.saving = true; this.error = ''; request.subscribe({ next: () => { this.saving = false; this.notice = message; this.cdr.detectChanges(); next(); }, error: (e: unknown) => { this.saving = false; this.error = apiErrorMessage(e, 'Inventory operation failed.'); this.cdr.detectChanges(); } }); }

  state(row: StockRow) {
    if ((row.available ?? 0) <= 0) return 'Out of stock';
    if ((row.reorderLevel ?? 0) > 0 && (row.available ?? 0) <= (row.reorderLevel ?? 0)) return 'Low stock';
    return row.state || 'Available';
  }

  private asArray(value: any): any[] {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.content)) return value.content;
    if (Array.isArray(value?.items)) return value.items;
    if (Array.isArray(value?.data)) return value.data;
    return [];
  }
}
