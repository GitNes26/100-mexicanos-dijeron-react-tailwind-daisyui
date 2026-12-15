import { version } from "../../package.json";

export default function VersionSistema({ className }) {
   return <span className={className}>Versión {version}</span>;
}
