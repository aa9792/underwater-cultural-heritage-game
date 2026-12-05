import { createRoot } from "react-dom/client";
import StudentGame from "../app/StudentGame";
import TeacherPage from "../app/teacher/page";
import "../app/globals.css";

const path = window.location.pathname.replace(/\/+$/, "");
createRoot(document.getElementById("root")!).render(path === "/teacher" ? <TeacherPage /> : <StudentGame />);
