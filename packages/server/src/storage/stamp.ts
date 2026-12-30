/** 备份文件名里的时刻。冒号换成横线，因为有的系统不允许文件名带冒号。 */
export const stampOf = (time: Date) => time.toISOString().replaceAll(":", "-");
export const timeOf = (stamp: string) => new Date(stamp.replace(/T(\d\d)-(\d\d)-/, "T$1:$2:"));
