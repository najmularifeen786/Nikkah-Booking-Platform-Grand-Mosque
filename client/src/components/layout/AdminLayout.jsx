import { NavLink, Outlet } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  CalendarClock,
  CreditCard,
  FileCheck2,
  FolderKanban,
  LayoutDashboard,
  Sparkles
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function AdminLayout() {
  const { user } = useAuth();

  const links = [
    { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/admin/applications', label: 'Applications', icon: FolderKanban },
    { to: '/admin/payments', label: 'Payments Queue', icon: CreditCard },
    { to: '/admin/documents', label: 'CNIC Documents', icon: FileCheck2 },
    { to: '/admin/ceremonies', label: 'Nikah Day & Certs', icon: Sparkles },
    { to: '/admin/schedule', label: 'Schedule & Settings', icon: CalendarClock },
    { to: '/admin/reports', label: 'Reports & Audit', icon: BarChart3 },
    { to: '/admin/knowledge', label: 'Chatbot KB & Escalations', icon: BookOpen }
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        <aside className="rounded-xl border border-slate-200 bg-white p-3 h-fit">
          <div className="px-3 py-2 border-b border-slate-100 mb-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Admin Console</p>
            <p className="text-xs font-medium text-mosque-emerald mt-0.5">{user?.role}</p>
          </div>
          <nav aria-label="Admin Navigation" className="space-y-1">
            {links.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-mosque-emerald text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </aside>
        <main className="min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
