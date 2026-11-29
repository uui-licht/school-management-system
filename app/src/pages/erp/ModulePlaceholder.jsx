import { useParams, Link } from 'react-router-dom';
import { Wrench, LockSimple } from '@phosphor-icons/react';
import { findMenuLabel, canOpen } from '../../data/menu';
import { getSession } from '../../lib/api';
import AppLogins from './hr/AppLogins';
import StaffAccess from './hr/StaffAccess';
import AllClasses from './classes/AllClasses';
import ClassForm from './classes/ClassForm';
import Timetable from './classes/Timetable';
import TeacherAvailability from './classes/TeacherAvailability';
import PeriodEngagement from './classes/PeriodEngagement';
import Subjects from './classes/Subjects';
import ExamsList from './exams/ExamsList';
import StudentLogins from './students/StudentLogins';
import ParentRegister from './students/ParentRegister';
import Communication from './comm/Communication';
import Homework from './homework/Homework';
import DailyLog from './expenses/DailyLog';
import Recurring from './expenses/Recurring';
import Certificates from './certificates/Certificates';
import { CERT_TYPES } from '../../lib/api';

// One page per certificate menu item (cert_slc, cert_character, …), all sharing the same register.
const CERT_PAGES = Object.fromEntries(Object.keys(CERT_TYPES).map((k) => [`cert_${k}`, function CertPage() { return <Certificates type={k} />; }]));
import StudentRegister from './students/StudentRegister';
import StudentForm from './students/StudentForm';
import PromoteStudents from './students/PromoteStudents';
import StudentPhotos from './students/StudentPhotos';
import IdCards from './students/IdCards';
import Documents from './students/Documents';
import FormBuilder from './students/FormBuilder';
import OnlineAdmissions from './website/OnlineAdmissions';
import BlogsNews from './website/BlogsNews';
import PhotoGallery from './website/PhotoGallery';
import WebsiteEditor from './website/WebsiteEditor';
import AcademicMapping from './academics/AcademicMapping';
import CurriculumTimeline from './academics/CurriculumTimeline';
import SyllabusProgress from './academics/SyllabusProgress';
import StudyResources from './academics/StudyResources';
import Quizzes from './academics/Quizzes';
import DesignCenter from './settings/DesignCenter';
import LeaveRequests from './attendance/LeaveRequests';
import StaffDocuments from './hr/StaffDocuments';
import FeeDashboard from './finance/FeeDashboard';
import FeeGeneration from './finance/FeeGeneration';
import CollectFee from './finance/CollectFee';
import ChallanList from './finance/ChallanList';
import BulkChallanPrint from './finance/BulkChallanPrint';
import Ledger from './finance/Ledger';
import FeeStructure from './finance/FeeStructure';
import ManualEntry from './attendance/ManualEntry';
import QrScanner from './attendance/QrScanner';
import AttendanceRegister from './attendance/AttendanceRegister';
import StaffRegister from './hr/StaffRegister';
import StaffForm from './hr/StaffForm';
import StaffAttendance from './hr/StaffAttendance';
import SalaryManagement from './hr/SalaryManagement';

// Built modules, keyed by sidebar menu id (data/menu.js).
const BUILT = {
  students_directory: StudentRegister,
  students_admissions: StudentForm,
  students_promotion: PromoteStudents,
  students_gallery: StudentPhotos,
  students_idcards: IdCards,
  students_documents: Documents,
  students_form_builder: FormBuilder,
  website_admissions: OnlineAdmissions,
  website_blogs: BlogsNews,
  website_gallery: PhotoGallery,
  website_builder: WebsiteEditor,
  academics_courses: AcademicMapping,
  academics_timeline: CurriculumTimeline,
  academics_progress: SyllabusProgress,
  academics_resources: StudyResources,
  academics_quizzes: Quizzes,
  settings_design: DesignCenter,
  attendance_leaves: LeaveRequests,
  hr_documents: StaffDocuments,
  fees_dashboard: FeeDashboard,
  fees_generate: FeeGeneration,
  fees_collect: CollectFee,
  fees_remaining: () => <ChallanList status="outstanding" />,
  fees_paid: () => <ChallanList status="paid" />,
  fees_bulk_print: BulkChallanPrint,
  fees_partial: () => <ChallanList status="partial" />,
  fees_due: () => <ChallanList status="due" />,
  fees_ledger: Ledger,
  fees_structure: FeeStructure,
  attendance_manual: ManualEntry,
  attendance_qr: QrScanner,
  attendance_register: AttendanceRegister,
  attendance_staff: StaffAttendance,
  teachers_directory: () => <StaffRegister type="teacher" />,
  teachers_add: () => <StaffForm type="teacher" />,
  hr_staff: () => <StaffRegister />,
  hr_add_staff: () => <StaffForm type="other" />,
  hr_payroll: SalaryManagement,
  hr_credentials: () => <AppLogins />,
  teachers_credentials: () => <AppLogins type="teacher" />,
  hr_access: StaffAccess,
  classes_all: AllClasses,
  classes_add: ClassForm,
  classes_timetable: Timetable,
  classes_availability: TeacherAvailability,
  classes_engagement: PeriodEngagement,
  academics_subjects: Subjects,
  academics_exams: ExamsList,
  students_credentials: StudentLogins,
  parents_directory: ParentRegister,
  communication: Communication,
  parents_communication: Communication,
  academics_homework: Homework,
  expenses_daily: DailyLog,
  expenses_recurring: Recurring,
  ...CERT_PAGES,
};

// Modules that are not built yet show a placeholder.
export default function ModulePlaceholder() {
  const { moduleId } = useParams();
  if (!canOpen(moduleId, getSession())) {
    return (
      <div className="card mx-auto mt-10 flex max-w-md flex-col items-center gap-2 p-10 text-center">
        <LockSimple size={36} className="text-brand" />
        <p className="font-bold">You don't have access to this section.</p>
        <p className="text-sm muted">Ask the principal to give you access in Staff Access.</p>
        <Link to="/erp" className="mt-2 rounded-lg bg-brand px-4 py-2 text-sm font-bold text-white">Back to Dashboard</Link>
      </div>
    );
  }
  const Built = BUILT[moduleId];
  if (Built) return <Built key={moduleId} />;
  const info = findMenuLabel(moduleId) ?? { label: 'Unknown module' };
  return (
    <div className="mx-auto max-w-3xl">
      <p className="text-xs font-semibold uppercase tracking-wide muted">{info.group ?? 'ERP'}</p>
      <h1 className="text-2xl font-black">{info.label}</h1>
      <div className="card mt-5 flex flex-col items-center gap-2 p-10 text-center">
        <Wrench size={36} className="text-brand" />
        <p className="font-bold">This module is coming in a later phase.</p>
        <p className="max-w-md text-sm muted">This module is planned, and will be built once its layout and fields are specified.</p>
        <Link to="/erp" className="mt-2 rounded-lg bg-brand px-4 py-2 text-sm font-bold text-white">Back to Dashboard</Link>
      </div>
    </div>
  );
}
