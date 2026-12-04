import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { CrmApiService, PackageRequest, PackageResponse } from '../crm-api.service';
import { ToastService } from '../../toast/toast.service';
import { finalize } from 'rxjs/operators';
import { LoadingSpinnerComponent } from '../../shared/loading-spinner/loading-spinner.component';
import { apiErrorMessage, controlError } from '../../shared/form-validation';

import { NativeToggleDirective } from '../../shared/native-toggle.directive';

@Component({
  selector: 'app-packages',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, LoadingSpinnerComponent, NativeToggleDirective],
  templateUrl: './packages.component.html',
  styleUrls: ['./packages.component.scss'],
})
export class PackagesComponent implements OnInit {
  private fb = inject(FormBuilder);
  packages: PackageResponse[] = [];
  loading = false;
  error = '';
  editing?: PackageResponse;
  showAll = false;
  page = 0;
  pageSize = 10;

  form = this.fb.group({
    packageName: ['', Validators.required],
    sessionsPurchased: [1, [Validators.required, Validators.min(1)]],
    sessionsBonus: [0, Validators.min(0)],
    pricePerSession: [0, [Validators.required, Validators.min(0)]],
    totalPrice: [0, [Validators.required, Validators.min(0)]],
    validityDays: [30, Validators.min(0)],
    birthdayDiscountPct: [0, Validators.min(0)],
    rechargeDiscountPct: [0, Validators.min(0)],
    canUpgrade: [false],
    displayOrder: [0, Validators.min(0)],
  });

  constructor(private api: CrmApiService, private toast: ToastService, private cdr: ChangeDetectorRef) {}

  ngOnInit() {
    this.load();
  }

  load() {
    this.loading = true;
    this.error = '';
    this.cdr.detectChanges();

    const req = this.showAll ? this.api.listAllPackages() : this.api.listPackages();
    req.subscribe({
      next: (rows: any) => {
        this.packages = this.asArray<PackageResponse>(rows);
        this.loading = false;
        this.error = '';
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.loading = false;
        this.error = err?.error?.message || err?.message || 'Unable to load packages';
        this.toast.error(this.error);
        this.cdr.detectChanges();
      },
    });
  }

  pagedPackages(): PackageResponse[] {
    const start = this.page * this.pageSize;
    return this.packages.slice(start, start + this.pageSize);
  }

  get pageCount(): number {
    return Math.max(1, Math.ceil(this.packages.length / this.pageSize));
  }

  previousPage() { if (this.page > 0) { this.page -= 1; this.cdr.detectChanges(); } }
  nextPage() { if (this.page < this.pageCount - 1) { this.page += 1; this.cdr.detectChanges(); } }

  private asArray<T>(value: any): T[] {
    if (Array.isArray(value)) return value;
    if (Array.isArray(value?.data)) return value.data;
    if (Array.isArray(value?.content)) return value.content;
    if (Array.isArray(value?.items)) return value.items;
    return [];
  }

  edit(pkg: PackageResponse) {
    this.editing = pkg;
    this.form.patchValue({
      packageName: pkg.packageName,
      sessionsPurchased: pkg.sessionsPurchased,
      sessionsBonus: pkg.sessionsBonus ?? 0,
      pricePerSession: pkg.pricePerSession ?? 0,
      totalPrice: pkg.totalPrice,
      validityDays: pkg.validityDays ?? 30,
      birthdayDiscountPct: pkg.birthdayDiscountPct ?? 0,
      rechargeDiscountPct: pkg.rechargeDiscountPct ?? 0,
      canUpgrade: !!pkg.canUpgrade,
      displayOrder: pkg.displayOrder ?? 0,
    });
  }

  reset() {
    this.editing = undefined;
    this.form.reset({
      packageName: '',
      sessionsPurchased: 1,
      sessionsBonus: 0,
      pricePerSession: 0,
      totalPrice: 0,
      validityDays: 30,
      birthdayDiscountPct: 0,
      rechargeDiscountPct: 0,
      canUpgrade: false,
      displayOrder: 0,
    });
  }

  save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.cdr.detectChanges();
      return;
    }
    const payload = this.form.getRawValue() as PackageRequest;
    const req = this.editing ? this.api.updatePackage(this.editing.id, payload) : this.api.createPackage(payload);
    this.loading = true;
    this.cdr.detectChanges();
    req.pipe(finalize(() => {
      this.loading = false;
      this.cdr.detectChanges();
    })).subscribe({
      next: () => {
        this.toast.success(this.editing ? 'Package updated' : 'Package created');
        this.reset();
        this.load();
      },
      error: (err) => this.toast.error(apiErrorMessage(err, 'Unable to save package')),
    });
  }

  fieldError(name: string, label: string): string {
    return controlError(this.form.get(name), label);
  }

  deactivate(pkg: PackageResponse) {
    this.api.deactivatePackage(pkg.id).subscribe({
      next: () => {
        this.toast.success('Package deactivated');
        this.load();
      },
      error: (err) => {
        this.toast.error(err?.message || 'Unable to deactivate package');
        this.cdr.detectChanges();
      },
    });
  }

  reactivate(pkg: PackageResponse) {
    this.api.reactivatePackage(pkg.id).subscribe({
      next: () => {
        this.toast.success('Package reactivated');
        this.load();
      },
      error: (err) => {
        this.toast.error(err?.message || 'Unable to reactivate package');
        this.cdr.detectChanges();
      },
    });
  }
}
