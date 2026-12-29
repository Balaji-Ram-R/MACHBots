export const business = {
  name: 'M.A.C.H Robotic',
  location: 'Bengaluru, India',
  email: 'contact@machrobotic.com',
  phone: '',
  whatsapp: '',
  origin: 'https://robogen-robotics-showroom.marinebasin1.chatgpt.site',
  splinePreview: 'https://prod.spline.design/kZDDjO5HuC9GJUM2/scene.splinecode',
  splineSource: 'https://prod.spline.design/kZDDjO5HuC9GJUM2/scene.splinecode',
};

// Publish only media that the business has approved. No demo entries are presented as client work.
// {title, category, robot, description, type: 'image'|'video', src, poster, alt, captions, approved: true}
export const performances = [];

// Team member introductions shown on /about/. Add individual names, portraits (`photo`), and bios here.
export const teamMembers = [
  {
    id: 'founder',
    initials: '01',
    badge: 'LEADERSHIP',
    role: 'Founder & Strategy',
    name: 'Leadership & Vision',
    bio: 'Steers M.A.C.H Robotic in Bengaluru—connecting academic institutions, live brand experiences, and next-generation humanoid robotics across India.',
    focus: ['Robotics Strategy', 'Academic Partnerships', 'Client Experiences'],
  },
  {
    id: 'robotics',
    initials: '02',
    badge: 'MECHATRONICS',
    role: 'Head of Robotics & Systems',
    name: 'Hardware & Actuation',
    bio: 'Leads global platform sourcing, actuator readiness, custom sensor payloads, and lab-grade safety calibration across Unitree R1 Air and G1 EDU U9 units.',
    focus: ['Unitree R1 & G1', 'Sensor Payloads', 'Safety Calibration'],
  },
  {
    id: 'embodied-ai',
    initials: '03',
    badge: 'EMBODIED AI',
    role: 'AI & Simulation Architect',
    name: 'Embodied AI & Sim-to-Real',
    bio: 'Develops ROS2 control pipelines, NVIDIA Isaac Sim environments, and expressive interactive routines for research labs and live showcases.',
    focus: ['Isaac Sim', 'ROS2 / Python', 'Interactive Autonomy'],
  },
  {
    id: 'operations',
    initials: '04',
    badge: 'FIELD OPS',
    role: 'Field Engineering & Lab Operations',
    name: 'Deployment & Support',
    bio: 'Coordinates turnkey event logistics, university robotics lab commissioning, faculty workshops, and live telemetry supervision on site.',
    focus: ['On-Site Engineering', 'Lab Commissioning', 'Event Supervision'],
  },
];
