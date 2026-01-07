
export interface NATRule {
  privateIp: string;
  publicIp: string;
  portStart: number;
  portEnd: number;
  protocol: 'tcp' | 'udp' | 'icmp';
  rawCommand: string;
}

export interface GeneratorConfig {
  privateSubnet: string;
  publicStartIp: string;
  interfaceName: string;
  portStart: number;
  portsPerUser: number;
}
