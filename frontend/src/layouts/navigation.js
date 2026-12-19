import { BarChart3, Building2, CalendarDays, CalendarPlus, CheckCircle2, ClipboardList, Compass, History, Hourglass, LayoutDashboard, MapPin, ScanLine, ScrollText, ShieldCheck, Ticket, Users, UsersRound, Bell, UserRound } from 'lucide-react'

const common = (base) => [['Notifications', `${base}/notifications`, Bell], ['Profile', `${base}/profile`, UserRound]]

export const NAV = {
  student: {
    title: 'Student',
    items: [
      ['Dashboard', '/student', LayoutDashboard], ['Explore Events', '/student/events', Compass],
      ['My Registrations', '/student/registrations', ClipboardList], ['QR Tickets', '/student/tickets', Ticket],
      ['My Clubs', '/student/clubs', UsersRound], ...common('/student'),
    ],
  },
  organiser: {
    title: 'Organiser',
    items: [
      ['Dashboard', '/organiser', LayoutDashboard], ['Create Event', '/organiser/create', CalendarPlus],
      ['My Events', '/organiser/events', CalendarDays], ['Scheduling', '/organiser/schedule', Hourglass],
      ['Registrations', '/organiser/registrations', ClipboardList], ['Event Analytics', '/organiser/analytics', BarChart3],
      ...common('/organiser'),
    ],
  },
  faculty: {
    title: 'Faculty',
    items: [
      ['Dashboard', '/faculty', LayoutDashboard], ['Pending Approvals', '/faculty/pending', Hourglass],
      ['Approved Events', '/faculty/approved', CheckCircle2], ['Approval History', '/faculty/history', History],
      ['Clubs', '/faculty/clubs', UsersRound],
      ...common('/faculty'),
    ],
  },
  admin: {
    title: 'Administrator',
    items: [
      ['Dashboard', '/admin', LayoutDashboard], ['Club Verification', '/admin/clubs', ShieldCheck],
      ['User Management', '/admin/users', Users], ['Event Management', '/admin/events', CalendarDays],
      ['Venues', '/admin/venues', MapPin], ['Audit Logs', '/admin/audit', ScrollText],
      ...common('/admin'),
    ],
  },
}

export const SCANNER_ITEM = ['QR Scanner', '/scanner', ScanLine]
export const CLUB_ICON = Building2
