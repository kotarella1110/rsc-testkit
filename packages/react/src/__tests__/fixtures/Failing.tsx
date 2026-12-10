export async function Failing({ message }: { message: string }): Promise<never> {
  throw new Error(message);
}
