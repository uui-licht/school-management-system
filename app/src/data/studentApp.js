// Student app tools: one tile per screen. `live: true` = connected to real data.
import {
  Wallet, CalendarCheck, CalendarX, Notebook, ChalkboardSimple, ClipboardText, Lightning, Bell, Medal,
  Clock, FolderOpen, ChatsCircle, UserCircle, NotePencil, IdentificationCard, WarningOctagon, ChalkboardTeacher,
} from '@phosphor-icons/react';

export const tools = [
  { id: 'fees', label: 'My Fees', icon: Wallet, color: '#F2672A', live: true },
  { id: 'attendance', label: 'Attendance', icon: CalendarCheck, color: '#2DB55D', live: true },
  { id: 'results', label: 'Results', icon: Medal, color: '#7E4FE0', live: true },
  { id: 'timetable', label: 'Timetable', icon: Clock, color: '#2F7FEA', live: true },
  { id: 'teachers', label: 'Teachers', icon: ChalkboardTeacher, color: '#21B3A8', live: true },
  { id: 'profile', label: 'Profile', icon: UserCircle, color: '#F4B41A', live: true },
  { id: 'homework', label: 'Homework', icon: Notebook, color: '#7E4FE0', live: true },
  { id: 'classwork', label: 'Classwork', icon: ChalkboardSimple, color: '#21B3A8', live: true },
  { id: 'assignments', label: 'Assignments', icon: ClipboardText, color: '#2F7FEA', live: true },
  { id: 'quizzes', label: 'Live Quizzes', icon: Lightning, color: '#2DB55D', live: true },
  { id: 'leaves', label: 'Leaves', icon: CalendarX, color: '#F4B41A', live: true },
  { id: 'alerts', label: 'Alerts', icon: Bell, color: '#E8384F', live: true },
  { id: 'resources', label: 'Resources', icon: FolderOpen, color: '#2F7FEA', live: true },
  { id: 'messages', label: 'Messages', icon: ChatsCircle, color: '#F4B41A', live: true },
  { id: 'notes', label: 'Notes', icon: NotePencil, color: '#F2672A' },
  { id: 'idcard', label: 'ID Card', icon: IdentificationCard, color: '#2DB55D', live: true },
  { id: 'complaints', label: 'Complaints', icon: WarningOctagon, color: '#E8384F', live: true },
];
