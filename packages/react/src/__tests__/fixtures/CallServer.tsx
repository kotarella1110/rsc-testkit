type Props = {
  generate: (props: { id: string }) => Promise<unknown>;
  description: string;
  id: string;
};

export async function CallServer({ generate, description, id }: Props) {
  return <pre>{JSON.stringify({ result: await generate({ id }), description })}</pre>;
}
