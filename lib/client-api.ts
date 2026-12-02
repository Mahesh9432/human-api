export async function api<T>(path:string, method="GET", data?:unknown):Promise<T> {
  const response=await fetch("/api"+path,{method,cache:"no-store",...(data===undefined?{}:{headers:{"Content-Type":"application/json"},body:JSON.stringify(data)})});
  const result=await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error?.message??"The request failed."),{status:response.status,details:result.error?.details});
  return result.data as T;
}
