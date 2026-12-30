/** 这一页是不是用后退回来的。这时要一次画完，浏览器才能回到原来滚到的地方。 */
let back = false;

export const isReturning = () => back;
export const setReturning = (value: boolean) => {
  back = value;
};
