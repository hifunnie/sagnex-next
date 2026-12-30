import type { ReactNode } from "react";
import styles from "./Gallery.module.css";

export function Section({ title, about, children }: { title: string; about: string; children: ReactNode }) {
  return (
    <section className={styles.section} aria-label={title}>
      <h2>{title}</h2>
      <p className={styles.about}>{about}</p>
      {children}
    </section>
  );
}

/** 横着排开的一组零件。 */
export const Row = ({ children }: { children: ReactNode }) => <div className={styles.row}>{children}</div>;

export function Sample({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className={styles.sample}>
      <span className={styles.name}>{name}</span>
      {children}
    </div>
  );
}
