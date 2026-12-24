import { LoaderCircle } from "lucide-react";
import styles from "./Spinner.module.css";

const Spinner = (props) => <LoaderCircle {...props} className={styles.spinner} />;
export default Spinner;
