import { ChangeDetectorRef, Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { AppTheme, ThemeService } from '../theme.service';
import { AuthService } from '../auth.service';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <nav class="sidebar">
      <header class="sidebar-header">
        <span class="brand-mark">PV</span>
        <span>
          <strong>PlayVille</strong>
          <small>Admin CRM</small>
        </span>
        <button class="logout-button" type="button" (click)="logout()">Logout</button>
      </header>
      <nav class="nav-list" aria-label="Admin navigation">
        <section class="nav-group">
          <h2>Customer Operations</h2>
          <ul>
            <li><a routerLink="/admin/customers" routerLinkActive="active">Customers</a></li>
            <li><a routerLink="/admin/customers/new" routerLinkActive="active">Onboard Customer</a></li>
            <li><a routerLink="/admin/kids" routerLinkActive="active">Kids</a></li>
            <li><a routerLink="/admin/checkin" routerLinkActive="active">Check-in / Check-out</a></li>
            <li><a routerLink="/admin/enquiries" routerLinkActive="active">Enquiries</a></li>
          </ul>
        </section>

        <section class="nav-group">
          <h2>Sales &amp; Finance</h2>
          <ul>
            <li><a routerLink="/admin/packages" routerLinkActive="active">Packages</a></li>
            <li><a routerLink="/admin/purchases" routerLinkActive="active">Purchases</a></li>
            <li><a routerLink="/admin/invoices" routerLinkActive="active">Invoices</a></li>
          </ul>
        </section>

        <section class="nav-group">
          <h2>Bookings &amp; Events</h2>
          <ul>
            <li><a routerLink="/admin/bookings" routerLinkActive="active">Bookings</a></li>
            <li><a routerLink="/admin/birthday-bookings" routerLinkActive="active">Birthday Calendar</a></li>
            <li><a routerLink="/admin/birthday-enquiries-calendar" routerLinkActive="active">Birthday Enquiries</a></li>
            <li><a routerLink="/admin/birthday-bookings/new" routerLinkActive="active">New Birthday Booking</a></li>
            <li><a routerLink="/admin/birthday-booking-policy" routerLinkActive="active">Birthday Settings</a></li>
            <li><a routerLink="/admin/birthday-decoration-packages" routerLinkActive="active">Decoration Packages</a></li>
            <li *ngIf="canConfigure"><a routerLink="/admin/birthday-offerings" routerLinkActive="active">Birthday Offerings</a></li>
          </ul>
        </section>

        <section class="nav-group">
          <h2>Reporting</h2>
          <ul>
            <li><a routerLink="/admin/trial-reports" routerLinkActive="active">Trial Reports</a></li>
            <li *ngIf="canConfigure"><a routerLink="/admin/audit-report" routerLinkActive="active">Audit Report</a></li>
          </ul>
        </section>

        <section class="nav-group">
          <h2>Inventory &amp; Team</h2>
          <ul>
            <li><a routerLink="/admin/inventory" routerLinkActive="active">Inventory</a></li>
            <li><a routerLink="/admin/staff" routerLinkActive="active">Staff</a></li>
          </ul>
        </section>

        <section class="nav-group" *ngIf="canConfigure">
          <h2>Compliance</h2>
          <ul>
            <li *ngIf="canConfigure"><a routerLink="/admin/disclaimer-dashboard" routerLinkActive="active">Disclaimer Records</a></li>
            <li *ngIf="canConfigure"><a routerLink="/admin/disclaimer-templates" routerLinkActive="active">Disclaimer Templates</a></li>
          </ul>
        </section>

        <section class="nav-group" *ngIf="isAdmin">
          <h2>Communications</h2>
          <ul>
            <li *ngIf="isAdmin"><a routerLink="/admin/email-settings" routerLinkActive="active">Email Configuration</a></li>
            <li *ngIf="isAdmin"><a routerLink="/admin/email-templates" routerLinkActive="active">Email Templates</a></li>
            <li *ngIf="isAdmin"><a routerLink="/admin/email-deliveries" routerLinkActive="active">Email Deliveries</a></li>
          </ul>
        </section>

        <section class="nav-group" *ngIf="isAdmin">
          <h2>Administration</h2>
          <ul>
            <li *ngIf="isAdmin"><a routerLink="/admin/branches" routerLinkActive="active">Branch Settings</a></li>
          </ul>
        </section>
      </nav>
      <section class="theme-card">
        <span>Theme</span>
        <div class="theme-switch">
          <button type="button" [class.active]="theme === 'light'" (click)="setTheme('light')">Light</button>
          <button type="button" [class.active]="theme === 'dark'" (click)="setTheme('dark')">Dark</button>
        </div>
      </section>
    </nav>
  `,
  styles: [
    `
      .sidebar {
        padding: 1rem;
        font-family: var(--font-ui);
        color: var(--text-strong);
      }
      .sidebar-header {
        font-weight: 700;
        font-size: 1rem;
        margin-bottom: 1.25rem;
        display: flex;
        gap: 0.75rem;
        align-items: center;
        flex-wrap: wrap;
      }
      .logout-button {
        margin-left: auto;
        border: 1px solid var(--border);
        background: transparent;
        color: var(--text-muted);
        border-radius: 999px;
        padding: 0.35rem 0.7rem;
        cursor: pointer;
        font-weight: 700;
      }
      .logout-button:hover {
        background: var(--surface-hover);
        color: var(--text);
      }
      .brand-mark {
        width: 2.5rem;
        height: 2.5rem;
        border-radius: 0.9rem;
        display: grid;
        place-items: center;
        color: #ffffff;
        background: linear-gradient(135deg, var(--brand-blue), var(--brand-pink));
        box-shadow: var(--shadow-pop);
        letter-spacing: 0.04em;
      }
      .sidebar-header small {
        display: block;
        color: var(--text-muted);
        font-weight: 600;
        margin-top: 0.1rem;
      }
      .nav-list {
        margin: 0;
        display: flex;
        flex-direction: column;
        gap: 1rem;
      }
      .nav-group {
        margin: 0;
      }
      .nav-group h2 {
        color: var(--text-muted);
        font-size: 0.68rem;
        font-weight: 800;
        letter-spacing: 0.08em;
        margin: 0 0 0.35rem 0.75rem;
        text-transform: uppercase;
      }
      .nav-group ul {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-direction: column;
        gap: 0.2rem;
      }
      .nav-list a {
        text-decoration: none;
        color: var(--text);
        padding: 0.62rem 0.75rem;
        border-radius: 0.65rem;
        display: inline-block;
        width: 100%;
        transition: background 160ms ease, color 160ms ease, transform 160ms ease;
      }
      .nav-list a.active {
        background: var(--nav-active);
        color: var(--brand-blue-strong);
        font-weight: 600;
        box-shadow: inset 3px 0 0 var(--brand-yellow);
      }
      .nav-list a:hover {
        background: var(--surface-hover);
        transform: translateX(2px);
      }
      .theme-card {
        margin-top: 1.25rem;
        padding: 0.75rem;
        border-radius: 0.85rem;
        background: var(--surface-soft);
        border: 1px solid var(--border);
      }
      .theme-card > span {
        display: block;
        color: var(--text-muted);
        font-size: 0.8rem;
        font-weight: 700;
        margin-bottom: 0.5rem;
      }
      .theme-switch {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 0.35rem;
      }
      .theme-switch button {
        border: 0;
        border-radius: 0.6rem;
        padding: 0.45rem 0.55rem;
        background: transparent;
        color: var(--text);
        font-weight: 700;
        cursor: pointer;
      }
      .theme-switch button.active {
        background: var(--brand-blue);
        color: #fff;
      }
    `,
  ],
})
export class SidebarComponent {
  theme: AppTheme = 'light';
  isAdmin = false;
  canConfigure = false;

  constructor(private themeService: ThemeService, private auth: AuthService, private cdr: ChangeDetectorRef, private router: Router) {
    this.themeService.theme$.subscribe((theme) => {
      this.theme = theme;
      this.cdr.markForCheck();
    });
    this.isAdmin = this.auth.getUser()?.role?.toLowerCase() === 'admin';
    this.canConfigure = ['admin', 'manager'].includes(this.auth.getUser()?.role?.toLowerCase() ?? '');
  }

  setTheme(theme: AppTheme) {
    this.themeService.setTheme(theme);
  }

  logout() {
    const confirmed = window.confirm('Are you sure you want to log out?');
    if (!confirmed) {
      return;
    }

    this.auth.logout();
    this.router.navigateByUrl('/login');
  }
}
