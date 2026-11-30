export interface SupabaseRpcClient {
  rpc: (
    fn: string,
    params: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

/**
 * Integrates the central transaction engine with Supabase PostgreSQL atomic RPCs.
 */
export async function executeSupabaseTransfer(
  client: SupabaseRpcClient,
  params: {
    fromAccountId: string;
    toAccountId: string;
    amountPaise: number;
    paymentMethod: string;
    notes?: string;
    idempotencyKey: string;
    occurredAt?: string;
  },
) {
  const { data, error } = await client.rpc('execute_transfer_atomic', {
    p_from_account_id: params.fromAccountId,
    p_to_account_id: params.toAccountId,
    p_amount_paise: params.amountPaise,
    p_payment_method: params.paymentMethod,
    p_notes: params.notes ?? null,
    p_idempotency_key: params.idempotencyKey,
    p_occurred_at: params.occurredAt ?? new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function executeSupabaseReversal(
  client: SupabaseRpcClient,
  transactionId: string,
  reason: string,
) {
  const { data, error } = await client.rpc('reverse_transaction_atomic', {
    p_transaction_id: transactionId,
    p_reason: reason,
  });
  if (error) throw new Error(error.message);
  return data;
}
