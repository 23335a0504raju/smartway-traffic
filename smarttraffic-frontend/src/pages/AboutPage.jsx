import { Page, Panel } from '../components/ui';

const AboutPage = () => {
  const teamMembers = [
    { name: 'Atmakuri Neelima', role: '22331A0507', initial: 'N' },
    { name: 'Ch. Raju', role: '23335A0504', initial: 'R' },
    { name: 'Gorle Prasad Rao', role: '22331A0556', initial: 'P' },
    { name: 'D. Geetha Sri', role: '22335A0505', initial: 'G' },
  ];

  return (
    <Page title="Intelligent Traffic Management for Smart Cities" description="B.Tech project, Computer Science and Engineering">
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <Panel title="Abstract">
          <p className="text-sm leading-relaxed">Traffic congestion is a major problem in modern cities, leading to delays, increased fuel consumption, and emergency response inefficiencies. <strong>Smart Way Traffic</strong> is an intelligent system designed to analyze traffic flow, detect congestion, and optimize signal timings using AI-powered video analysis.</p>
        </Panel>
        <Panel title="Project team" description="Supervised by Dr. C. Kalyan Chakravarthy, Professor" bodyClassName="divide-y divide-line">
          {teamMembers.map((m) => (
            <div key={m.role} className="flex justify-between gap-3 px-5 py-3 text-sm">
              <span className="font-medium">{m.name}</span><span className="tabular-nums text-muted">{m.role}</span>
            </div>
          ))}
        </Panel>
        <Panel title="Contact">
          <p className="text-sm">smilyraju8464@gmail.com<br />6281924785</p>
        </Panel>
      </div>
    </Page>
  );
};

export default AboutPage;
