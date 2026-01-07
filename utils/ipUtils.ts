
export const ipToLong = (ip: string): number => {
  return ip.split('.').reduce((ipInt, octet) => {
    return (ipInt << 8) + parseInt(octet, 10);
  }, 0) >>> 0;
};

export const longToIp = (ipInt: number): string => {
  return (
    (ipInt >>> 24) +
    '.' +
    ((ipInt >> 16) & 255) +
    '.' +
    ((ipInt >> 8) & 255) +
    '.' +
    (ipInt & 255)
  );
};

export const getSubnetHosts = (cidr: string): string[] => {
  const [address, maskStr] = cidr.split('/');
  const mask = parseInt(maskStr, 10);
  const ipInt = ipToLong(address);
  
  const numHosts = Math.pow(2, 32 - mask);
  const networkInt = (ipInt & (0xffffffff << (32 - mask))) >>> 0;
  
  const hosts: string[] = [];
  // Skip network address and broadcast if mask < 31
  const start = mask < 31 ? 1 : 0;
  const end = mask < 31 ? numHosts - 1 : numHosts;
  
  for (let i = start; i < end; i++) {
    hosts.push(longToIp(networkInt + i));
  }
  return hosts;
};
