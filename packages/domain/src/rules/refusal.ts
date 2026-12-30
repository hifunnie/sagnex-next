/** 操作不符合规则。message 直接显示给使用者看。 */
export class Refusal extends Error {
  override name = "Refusal";
}
