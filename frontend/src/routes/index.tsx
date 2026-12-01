import { createBrowserRouter, Navigate } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { ROUTES } from './routePaths';
import RootLayout from '@/layouts/RootLayout';
import AdminLayout from '@/layouts/AdminLayout';
import RoleGuard from './RoleGuard';
import StudentGuard from './StudentGuard';

// ─── Page loading fallback ────────────────────────────────────────────────────────

function PageLoader() {
  return (
    <div
      className="flex min-h-[60vh] items-center justify-center"
      style={{ backgroundColor: 'var(--bg-primary)' }}
    >
      <div
        className="h-8 w-8 animate-spinner rounded-full border-2 border-[var(--border-strong)] border-t-[var(--color-brand)]"
        role="status"
        aria-label="Loading page"
      />
    </div>
  );
}

function withSuspense(Component: React.ComponentType) {
  return (
    <Suspense fallback={<PageLoader />}>
      <Component />
    </Suspense>
  );
}

// ─── Lazy-loaded pages ────────────────────────────────────────────────────────────

const HomePage     = lazy(() => import('@/pages/HomePage'));
const AboutPage    = lazy(() => import('@/pages/AboutPage'));
const CareersPage  = lazy(() => import('@/pages/CareersPage'));
const ProductsPage = lazy(() => import('@/pages/ProductsPage'));
const ProductDetailsPage = lazy(() => import('@/pages/ProductDetailsPage'));
const CartPage = lazy(() => import('@/pages/CartPage'));
const WishlistPage = lazy(() => import('@/pages/WishlistPage'));
const CheckoutPage = lazy(() => import('@/pages/CheckoutPage'));
const PaymentPage = lazy(() => import('@/pages/PaymentPage'));
const OrderSuccessPage = lazy(() => import('@/pages/OrderSuccessPage'));
const ServicesPage = lazy(() => import('@/pages/ServicesPage'));
const ProjectsPage = lazy(() => import('@/pages/ProjectsPage'));
const PartnersPage = lazy(() => import('@/pages/PartnersPage'));
const ContactPage  = lazy(() => import('@/pages/ContactPage'));
const BlogPage     = lazy(() => import('@/pages/BlogPage'));
const LoginPage    = lazy(() => import('@/pages/LoginPage'));
const SignupPage   = lazy(() => import('@/pages/SignupPage'));
const ForgotPasswordPage = lazy(() => import('@/pages/ForgotPasswordPage'));
const UpdatePasswordPage = lazy(() => import('@/pages/UpdatePasswordPage'));
const JobApplicationPage = lazy(() => import('@/pages/JobApplicationPage'));
const InternshipApplicationPage = lazy(() => import('@/pages/InternshipApplicationPage'));
const WorkshopRegistrationPage = lazy(() => import('@/pages/WorkshopRegistrationPage'));
const GeneralApplicationPage = lazy(() => import('@/pages/GeneralApplicationPage'));

// Workshop Pages
const Ros2ImmersionPage = lazy(() => import('@/pages/workshops/Ros2ImmersionPage'));
const Ros2ApplicationPage = lazy(() => import('@/pages/workshops/Ros2ApplicationPage'));
const Ros2SuccessPage = lazy(() => import('@/pages/workshops/Ros2SuccessPage'));

// Dashboard Pages
const DashboardProfile = lazy(() => import('@/pages/dashboard/DashboardProfile'));
const DashboardOrders = lazy(() => import('@/pages/dashboard/DashboardOrders'));
const DashboardPayments = lazy(() => import('@/pages/dashboard/DashboardPayments'));
const DashboardApplications = lazy(() => import('@/pages/dashboard/DashboardApplications'));

// Admin Pages

const PortalLayout = lazy(() => import('@/features/portal/components/PortalLayout'));
const StudentDashboard = lazy(() => import('@/features/portal/components/StudentDashboard'));
const CoursePlayer = lazy(() => import('@/features/portal/pages/CoursePlayer'));
const PortalAccount = lazy(() => import('@/features/portal/pages/PortalAccount'));
const PortalDoubts = lazy(() => import('@/features/portal/pages/PortalDoubts'));

const AdminOverview = lazy(() => import('@/pages/admin/AdminOverview'));
const AdminProducts = lazy(() => import('@/pages/admin/AdminProducts'));
const AdminEmployees = lazy(() => import('@/pages/admin/AdminEmployees'));
const AdminProjects = lazy(() => import('@/pages/admin/AdminProjects'));
const AdminWorkshops = lazy(() => import('@/pages/admin/AdminWorkshops'));
const AdminWorkshopMedia = lazy(() => import('@/pages/admin/AdminWorkshopMedia'));
const AdminJobs = lazy(() => import('@/pages/admin/AdminJobs'));
const AdminInternships = lazy(() => import('@/pages/admin/AdminInternships'));
const AdminUpcomingProjects = lazy(() => import('@/pages/admin/AdminUpcomingProjects'));
const AdminSettings = lazy(() => import('@/pages/admin/AdminSettings'));
const AdminCompany = lazy(() => import('@/pages/admin/AdminCompany'));
const AdminJourneys = lazy(() => import('@/pages/admin/AdminJourneys'));
const AdminApplications = lazy(() => import('@/pages/admin/AdminApplications'));
const AdminOrders = lazy(() => import('@/pages/admin/AdminOrders'));
const AdminPayments = lazy(() => import('@/pages/admin/AdminPayments'));
const AdminTeachers = lazy(() => import('@/pages/admin/AdminTeachers'));
const AdminMessages = lazy(() => import('@/pages/admin/AdminMessages'));
const AdminDoubts = lazy(() => import('@/pages/admin/AdminDoubts'));
const AdminUsers = lazy(() => import('@/pages/admin/AdminUsers'));
const AdminAdmins = lazy(() => import('@/pages/admin/AdminAdmins'));
const AdminLMS = lazy(() => import('@/pages/admin/AdminLMS'));
const AdminCourseBuilder = lazy(() => import('@/pages/admin/AdminCourseBuilder'));
const AdminPlaceholderPage = lazy(() => import('@/pages/admin/AdminPlaceholderPage'));

const DesignSystemPage = lazy(() => import('@/pages/DesignSystemPage'));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'));

// Policy Pages
const PrivacyPolicyPage = lazy(() => import('@/pages/policies/PrivacyPolicyPage'));
const TermsConditionsPage = lazy(() => import('@/pages/policies/TermsConditionsPage'));
const ShippingPolicyPage = lazy(() => import('@/pages/policies/ShippingPolicyPage'));
const CancellationRefundPage = lazy(() => import('@/pages/policies/CancellationRefundPage'));

// Teacher Pages
const TeacherLayout = lazy(() => import('@/layouts/TeacherLayout'));
const TeacherDoubts = lazy(() => import('@/pages/teacher/TeacherDoubts'));

// ─── Router ───────────────────────────────────────────────────────────────────────

export const router = createBrowserRouter([
  {
    // StudentGuard: bounces logged-in USER-role students directly to /portal
    element: <StudentGuard />,
    children: [
      {
    path: ROUTES.HOME,
    element: <RootLayout />,
        children: [
          { index: true,               element: withSuspense(HomePage) },
          { path: ROUTES.ABOUT,        element: withSuspense(AboutPage) },
          { path: ROUTES.CONTACT,      element: withSuspense(ContactPage) },
          { path: ROUTES.BLOG,         element: withSuspense(BlogPage) },
          { path: ROUTES.LOGIN,        element: withSuspense(LoginPage) },
          { path: ROUTES.SIGNUP,       element: withSuspense(SignupPage) },
          { path: ROUTES.FORGOT_PASSWORD, element: withSuspense(ForgotPasswordPage) },
            { path: ROUTES.UPDATE_PASSWORD, element: withSuspense(UpdatePasswordPage) },
          { path: ROUTES.CAREERS,      element: withSuspense(CareersPage) },
          { path: ROUTES.PRIVACY_POLICY, element: withSuspense(PrivacyPolicyPage) },
          { path: ROUTES.TERMS_CONDITIONS, element: withSuspense(TermsConditionsPage) },
          { path: ROUTES.SHIPPING_POLICY, element: withSuspense(ShippingPolicyPage) },
          { path: ROUTES.CANCELLATION_REFUND, element: withSuspense(CancellationRefundPage) },
          { path: ROUTES.DESIGN_SYSTEM, element: withSuspense(DesignSystemPage) },
          { path: ROUTES.NOT_FOUND,    element: withSuspense(NotFoundPage) },
          // Publicly viewable routes (GUEST allowed)
            { path: ROUTES.PRODUCTS,      element: withSuspense(ProductsPage) },
              { path: ROUTES.SERVICES,     element: withSuspense(ServicesPage) },
              { path: ROUTES.PROJECTS,     element: withSuspense(ProjectsPage) },
              { path: ROUTES.PARTNERS,     element: withSuspense(PartnersPage) },
              { path: ROUTES.CAREERS_JOB_APPLY, element: <div className="p-4 md:p-8 lg:p-10 max-w-7xl mx-auto min-h-[60vh]">{withSuspense(JobApplicationPage)}</div> },
              { path: ROUTES.CAREERS_INTERNSHIP_APPLY, element: <div className="p-4 md:p-8 lg:p-10 max-w-7xl mx-auto min-h-[60vh]">{withSuspense(InternshipApplicationPage)}</div> },
              { path: ROUTES.CAREERS_WORKSHOP_REGISTER, element: <div className="p-4 md:p-8 lg:p-10 max-w-7xl mx-auto min-h-[60vh]">{withSuspense(WorkshopRegistrationPage)}</div> },
              { path: ROUTES.CAREERS_GENERAL_APPLY, element: <div className="p-4 md:p-8 lg:p-10 max-w-7xl mx-auto min-h-[60vh]">{withSuspense(GeneralApplicationPage)}</div> },
              { path: ROUTES.PRODUCT_DETAILS, element: withSuspense(ProductDetailsPage) },

          // Protected routes (Login required)
          {
            element: <RoleGuard allowedRoles={['USER']} />,
            children: [
              { path: ROUTES.CART,         element: withSuspense(CartPage) },
              { path: ROUTES.CHECKOUT,     element: withSuspense(CheckoutPage) },
              { path: ROUTES.CHECKOUT_PAYMENT, element: withSuspense(PaymentPage) },
              { path: ROUTES.ORDER_SUCCESS, element: withSuspense(OrderSuccessPage) },
            ],
          },

          // USER ONLY restricted routes (Replaces the old Dashboard Sidebar layout)
          {
            element: <RoleGuard allowedRoles={['USER']} />,
            children: [
              { path: ROUTES.WISHLIST, element: withSuspense(WishlistPage) },
              { path: ROUTES.PROFILE, element: <div className="p-4 md:p-8 lg:p-10 max-w-7xl mx-auto min-h-[60vh]">{withSuspense(DashboardProfile)}</div> },
              { path: ROUTES.APPLICATIONS, element: <div className="p-4 md:p-8 lg:p-10 max-w-7xl mx-auto min-h-[60vh]">{withSuspense(DashboardApplications)}</div> },
              { path: ROUTES.ORDERS,  element: <div className="p-4 md:p-8 lg:p-10 max-w-7xl mx-auto min-h-[60vh]">{withSuspense(DashboardOrders)}</div> },
              { path: ROUTES.PAYMENT, element: <div className="p-4 md:p-8 lg:p-10 max-w-7xl mx-auto min-h-[60vh]">{withSuspense(DashboardPayments)}</div> },
            ],
          },
        ]
      },   // end RootLayout
    ],     // end StudentGuard children
  },       // end StudentGuard
  {
    path: ROUTES.PORTAL,
    element: <RoleGuard allowedRoles={['USER', 'STUDENT', 'ADMIN', 'SUPER_ADMIN']} />,
    children: [
      {
        element: withSuspense(PortalLayout),
        children: [
          { index: true, element: withSuspense(StudentDashboard) },
          { path: 'courses/:courseId', element: withSuspense(CoursePlayer) },
          { path: 'account', element: withSuspense(PortalAccount) },
          { path: 'doubts', element: withSuspense(PortalDoubts) },
          { path: '*', element: <div className="p-10 text-center"><h2 className="text-2xl font-bold text-[var(--text-primary)]">LMS Page Not Found</h2></div> },
        ],
      }
    ]
  },
  {
    path: ROUTES.TEACHER,
    element: <RoleGuard allowedRoles={['TEACHER']} />,
    children: [
      {
        element: withSuspense(TeacherLayout),
        children: [
          { index: true, element: withSuspense(TeacherDoubts) },
          { path: '*', element: <div className="p-10 text-center"><h2 className="text-2xl font-bold text-[var(--text-primary)]">Page Not Found</h2></div> },
        ],
      }
    ]
  },
  {
    path: ROUTES.ADMIN,
    element: <RoleGuard allowedRoles={['SUPER_ADMIN', 'ADMIN', 'CONTENT_MANAGER', 'ORDER_MANAGER', 'CAREER_MANAGER']} />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          { index: true, element: withSuspense(AdminOverview) },
          { path: 'dashboard', element: withSuspense(AdminOverview) },
          { path: 'products', element: withSuspense(AdminProducts) },
          { path: 'employees', element: withSuspense(AdminEmployees) },
          { path: 'journeys', element: withSuspense(AdminJourneys) },
          { path: 'projects', element: withSuspense(AdminProjects) },
          { path: 'workshops', element: withSuspense(AdminWorkshops) },
          { path: 'workshop-media', element: withSuspense(AdminWorkshopMedia) },
          { path: 'jobs', element: withSuspense(AdminJobs) },
          { path: 'upcoming-projects', element: withSuspense(AdminUpcomingProjects) },
          // Other routes fallback to placeholder for now (internships, etc.)
          { path: 'company', element: withSuspense(AdminCompany) },
          { path: 'orders', element: withSuspense(AdminOrders) },
          { path: 'payments', element: withSuspense(AdminPayments) },
          { path: 'internships', element: withSuspense(AdminInternships) },
          { path: 'applications', element: withSuspense(AdminApplications) },
          { path: 'email-history', element: <Suspense fallback={<PageLoader />}><AdminApplications defaultTab="EMAIL_HISTORY" /></Suspense> },
          { path: 'users', element: withSuspense(AdminUsers) },
            { path: 'lms', element: withSuspense(AdminLMS) },
          { path: 'course-builder', element: withSuspense(AdminCourseBuilder) },
          { path: 'admins', element: withSuspense(AdminAdmins) },
          { path: 'teachers', element: withSuspense(AdminTeachers) },
          { path: 'messages', element: withSuspense(AdminMessages) },
          { path: 'doubts', element: withSuspense(AdminDoubts) },
          { path: 'settings', element: withSuspense(AdminSettings) },
          { path: '*', element: withSuspense(AdminPlaceholderPage) },
        ],
      }
    ]
  },
  { path: ROUTES.WORKSHOP_ROS2_IMMERSION, element: withSuspense(Ros2ImmersionPage) },
  { path: ROUTES.WORKSHOP_ROS2_IMMERSION_APPLY, element: withSuspense(Ros2ApplicationPage) },
  { path: ROUTES.WORKSHOP_ROS2_IMMERSION_SUCCESS, element: withSuspense(Ros2SuccessPage) }
]);







