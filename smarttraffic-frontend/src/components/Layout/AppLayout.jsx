import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import {
    FiActivity, FiAlertTriangle, FiArchive, FiBarChart2, FiBell, FiCpu, FiFileText, FiGrid,
    FiInfo, FiMenu, FiMoon, FiPlay, FiSun, FiUploadCloud, FiUsers, FiX,
} from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';

const groups = [
    { label: 'Monitor', items: [
        { to: '/dashboard', icon: FiGrid, label: 'Dashboard' },
        { to: '/emergency', icon: FiAlertTriangle, label: 'Emergencies' },
        { to: '/alerts', icon: FiBell, label: 'Alerts' },
        { to: '/analytics', icon: FiBarChart2, label: 'Analytics' },
    ] },
    { label: 'Video AI', items: [
        { to: '/analysis', icon: FiUploadCloud, label: 'Videos' },
        { to: '/simulation', icon: FiPlay, label: 'Live detection' },
        { to: '/history', icon: FiFileText, label: 'Reports' },
    ] },
    { label: 'Simulation', items: [
        { to: '/sumo', icon: FiCpu, label: 'SUMO simulator' },
        { to: '/sumo-history', icon: FiArchive, label: 'SUMO history' },
    ] },
    { label: 'Project', items: [
        { to: '/users', icon: FiUsers, label: 'Users', superOnly: true },
        { to: '/about', icon: FiInfo, label: 'About' },
    ] },
];

const roleLabels = { super_admin: 'Super admin', admin: 'Admin' };

const AppLayout = () => {
    const [open, setOpen] = useState(false);
    const { user, access } = useAuth();
    const { theme, toggleTheme } = useTheme();
    const name = user?.user_metadata?.full_name || user?.user_metadata?.name || user?.email || 'User';

    const themeButton = (
        <button onClick={toggleTheme} aria-label="Toggle theme"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg">
            {theme === 'light' ? <FiMoon size={18} /> : <FiSun size={18} />}
        </button>
    );
    const brand = (
        <Link to="/dashboard" onClick={() => setOpen(false)} className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand text-brand-fg"><FiActivity size={20} /></span>
            <span className="leading-tight">
                <span className="block text-sm font-semibold">SmartWay Traffic</span>
                <span className="block text-[11px] text-muted">AI traffic monitoring</span>
            </span>
        </Link>
    );

    return (
        <div className="min-h-dvh lg:pl-60">
            <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface px-3 lg:hidden">
                {brand}
                <div className="flex items-center gap-1">
                    {themeButton}
                    <button onClick={() => setOpen(true)} aria-label="Open menu" className="grid h-9 w-9 place-items-center rounded-lg hover:bg-surface-2">
                        <FiMenu size={20} />
                    </button>
                </div>
            </header>

            {open && <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setOpen(false)} />}

            <aside className={`fixed inset-y-0 left-0 z-50 w-60 flex-col border-r border-line bg-surface lg:flex ${open ? 'flex' : 'hidden'}`}>
                <div className="flex h-16 items-center justify-between px-4">
                    {brand}
                    <button onClick={() => setOpen(false)} aria-label="Close menu" className="grid h-9 w-9 place-items-center rounded-lg hover:bg-surface-2 lg:hidden">
                        <FiX size={20} />
                    </button>
                </div>
                <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-3">
                    {groups.map((group) => (
                        <div key={group.label}>
                            <div className="mb-1.5 px-3 text-[11px] font-medium uppercase tracking-wider text-muted">{group.label}</div>
                            <div className="space-y-0.5">
                                {group.items.filter((i) => !i.superOnly || access.role === 'super_admin').map(({ to, icon: Icon, label }) => (
                                    <NavLink key={to} to={to} onClick={() => setOpen(false)}
                                        className={({ isActive }) => `flex h-9 items-center gap-3 rounded-lg px-3 text-sm transition-colors ${isActive
                                            ? 'bg-surface-2 font-semibold text-fg shadow-[inset_3px_0_0_var(--data)]'
                                            : 'text-muted hover:bg-surface-2 hover:text-fg'}`}>
                                        <Icon size={17} /> {label}
                                    </NavLink>
                                ))}
                            </div>
                        </div>
                    ))}
                </nav>
                <div className="flex items-center gap-1 border-t border-line p-3">
                    <Link to="/profile" onClick={() => setOpen(false)} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1.5 hover:bg-surface-2">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold uppercase">{name[0]}</span>
                        <span className="min-w-0 leading-tight">
                            <span className="block truncate text-xs font-medium">{name}</span>
                            <span className="block text-[11px] text-muted">{roleLabels[access.role] || ''}</span>
                        </span>
                    </Link>
                    {themeButton}
                </div>
            </aside>

            <main><Outlet /></main>
        </div>
    );
};

export default AppLayout;
