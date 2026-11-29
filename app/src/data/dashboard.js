// Mock dashboard data. Sample labels and values.
// Replace with real API data in the back-end phase.
export const kpis = [
  { label: 'Total Students', value: '9', color: 'red', icon: 'Student' },
  { label: 'Total Teachers', value: '32', color: 'blue', icon: 'ChalkboardTeacher' },
  { label: 'Total Users', value: '6/32', color: 'green', icon: 'UsersThree' },
  { label: 'Monthly Fees Collection', value: 'Rs. 24k', color: 'amber', icon: 'Coins' },
  { label: 'Monthly Expenses', value: 'Rs. 123k', color: 'purple', icon: 'Receipt' },
];

export const miniStats = [
  { label: "Today's Student", value: '0', caption: 'present today', tint: 'pink', icon: 'UserCheck' },
  { label: "Today's Income", value: '0', caption: 'collected today', tint: 'green', icon: 'TrendUp' },
  { label: "Today's Expenses", value: '0', caption: 'spent today', tint: 'indigo', icon: 'TrendDown' },
];
// Second tile label to be confirmed.
export const sparkStat = {
  label: 'Total Teachers', value: '89%',
  series: [62, 66, 64, 71, 74, 72, 79, 83, 86, 89].map((v, i) => ({ i, v })),
};

export const collection = [
  { name: 'Income', value: 24122, color: '#2F80ED' },
  { name: 'Expenses', value: 40, color: '#F2A516' },
];
export const feesSummary = [{ name: 'Fees', Paid: 1, Unpaid: 7 }];
export const admissions = [{ name: 'Admissions', Boys: 0, Girls: 3 }];

export const statStrip = [
  { label: 'Income', value: 'Rs. 24,122' },
  { label: 'Expenses', value: 'Rs. 40' },
  { label: 'Fees Paid', value: '1' },
  { label: 'Fees Unpaid', value: '7', alert: true },
  { label: 'Complaints Open', value: '0' },
  { label: 'Complaints Close', value: '0' },
];

// Neutral placeholder alert texts.
export const alerts = [
  { time: '09:59 AM', text: 'School alert', color: '#F7941D' },
  { time: '00:57 AM', text: 'School alert', color: '#F7941D' },
  { time: '00:25 AM', text: 'School alert', color: '#F7941D' },
];

export const feeList = [
  { name: 'ravi', cls: '10th Class (2024)', total: 'Rs. 1200' },
  { name: 'shamsher', cls: 'Class 1', total: 'Rs. 1500' },
  { name: 'test 10', cls: 'Class 1', total: 'Rs. 1200' },
  { name: 'ali', cls: 'Class 1', total: 'Rs. 1200' },
  { name: 'Usman_Ali', cls: 'Class 1', total: 'Rs. 1200' },
];
